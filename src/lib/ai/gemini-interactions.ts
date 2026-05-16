import { GoogleGenAI } from "@google/genai";
import { env } from "../env";
import { geminiModels } from "./models";
import { GENERATED_BOT_PROJECT_JSON_SCHEMA } from "../schemas/generated-bot-project";
import { stepsToTimeline } from "./agent-timeline";

let singleton: GoogleGenAI | null = null;

export function getGeminiGenAI(): GoogleGenAI {
  const key = env.geminiApiKey;
  if (!key) {
    throw new Error("Укажите GEMINI_API_KEY или GOOGLE_GENERATIVE_AI_API_KEY");
  }
  if (!singleton) {
    singleton = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "Api-Revision": geminiModels.interactionsApiRevision,
        },
      },
    });
  }
  return singleton;
}

/** Стандартные grounded-инструменты для агента кодогенерации. */
export const CODEGEN_INTERACTION_TOOLS = [
  { type: "google_search" as const, search_types: ["web_search" as const] },
  { type: "url_context" as const },
  { type: "code_execution" as const },
];

/**
 * Новый формат (Api-Revision ≥ 2026-05-20): только `response_format` с дискриминатором `type`,
 * MIME и схема внутри объекта. Поле `response_mime_type` на корне снято — иначе бэкенд
 * остаётся на legacy-ветке и валится с «responseFormat must be set when responseMimeType is set».
 */
export const CODEGEN_RESPONSE_FORMAT_API = {
  type: "text" as const,
  mime_type: "application/json" as const,
  schema: GENERATED_BOT_PROJECT_JSON_SCHEMA,
};

export type CreateCodegenInteractionArgs = {
  systemInstruction: string;
  input: string;
  previousInteractionId?: string;
  /** Колбэк на каждый статус после create и каждый poll, пока in_progress (для UI / NDJSON-стрим). */
  onInteractionUpdate?: (interaction: CodegenInteractionResult) => void;
};

export type CodegenInteractionResult = {
  id: string;
  status: string;
  steps?: unknown[];
  usage?: {
    total_input_tokens?: number;
    total_output_tokens?: number;
    total_tokens?: number;
  };
  error?: { message?: string };
};

/**
 * Один вызов Interactions (без стрима). При незавершённом статусе — несколько poll через get.
 */
export async function createCodegenInteraction(args: CreateCodegenInteractionArgs) {
  const client = getGeminiGenAI();
  const started = Date.now();
  const interaction = (await client.interactions.create({
    model: geminiModels.interactions,
    input: args.input,
    system_instruction: args.systemInstruction,
    tools: CODEGEN_INTERACTION_TOOLS,
    response_format: CODEGEN_RESPONSE_FORMAT_API,
    store: true,
    stream: false,
    previous_interaction_id: args.previousInteractionId,
  } as never)) as CodegenInteractionResult;

  args.onInteractionUpdate?.(interaction);
  let current: CodegenInteractionResult = interaction;
  let guard = 0;
  while (current.status === "in_progress" && guard++ < 120) {
    await new Promise((r) => setTimeout(r, 1500));
    current = (await client.interactions.get(current.id, {
      stream: false,
    } as never)) as CodegenInteractionResult;
    args.onInteractionUpdate?.(current);
  }

  return { interaction: current, durationMs: Date.now() - started };
}

/** Извлечь объединённый текст из последнего model_output (structured JSON). */
export function extractLastModelOutputText(steps: unknown[] | undefined): string {
  if (!steps?.length) return "";
  let last = "";
  for (const s of steps) {
    if (typeof s === "object" && s !== null && (s as { type?: string }).type === "model_output") {
      const content = (s as { content?: Array<{ type?: string; text?: string }> }).content;
      if (!content) continue;
      const parts = content
        .filter((c) => c.type === "text" && typeof c.text === "string")
        .map((c) => c.text!);
      if (parts.length) last = parts.join("\n");
    }
  }
  return last.trim();
}

/** Человекочитаемый журнал шагов агента для UI / записи в БД (без сырых типов вида `[model_output]`). */
export function summarizeInteractionSteps(steps: unknown[] | undefined): string {
  const entries = stepsToTimeline(steps);
  if (!entries.length) return "";
  const lines = entries.map((e) => {
    const detail = e.subtitle?.trim();
    return detail ? `• ${e.title}\n  ${detail.split("\n").join("\n  ")}` : `• ${e.title}`;
  });
  return lines.join("\n\n");
}
