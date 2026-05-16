import {
  BOT_CODEGEN_SANDBOX_FIX_PREFIX,
  BOT_CODEGEN_SYSTEM_PROMPT,
} from "./system-prompt";
import {
  createCodegenInteraction,
  extractLastModelOutputText,
  summarizeInteractionSteps,
  type CodegenInteractionResult,
} from "./gemini-interactions";
import { env } from "../env";
import { verifyPythonProjectInDocker } from "../sandbox/verify-python-project";
import {
  GeneratedBotProjectSchema,
  type GeneratedBotProject,
  assertRequiredProjectPaths,
} from "../schemas/generated-bot-project";
import { sanitizePgText } from "../sanitize-pg-text";
import { pipelineLog } from "../pipeline-logger";
import { filterApiSmokeTestsForAnonymousGet } from "../sandbox/smoke-test-filter";

export interface CodegenAgentResult {
  project: GeneratedBotProject;
  lastInteractionId: string;
  agentStepSummary: string;
  verifyLog: string;
  verifyAttempts: number;
  durationMs: number;
  usage?: { promptTokens?: number; candidatesTokens?: number; totalTokens?: number };
  /** Последний interaction.get — шаги для IDE-ленты (без сырого JSON проекта). */
  geminiInteractionSteps?: unknown[];
}

function parseProjectJson(text: string): GeneratedBotProject {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new Error(`Модель вернула невалидный JSON: ${e instanceof Error ? e.message : e}`);
  }
  const parsed = GeneratedBotProjectSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`JSON не соответствует схеме проекта: ${parsed.error.message}`);
  }
  assertRequiredProjectPaths(parsed.data);
  return {
    ...parsed.data,
    apiSmokeTests: filterApiSmokeTestsForAnonymousGet(parsed.data.apiSmokeTests),
  };
}

function projectFromInteraction(interaction: {
  status: string;
  steps?: unknown[];
  id: string;
  error?: { message?: string };
}): GeneratedBotProject {
  if (interaction.status !== "completed") {
    const detail = interaction.error?.message ?? interaction.status;
    throw new Error(`Gemini Interaction не завершён: ${detail}`);
  }
  const text = extractLastModelOutputText(interaction.steps as unknown[] | undefined);
  if (!text) throw new Error("Пустой ответ модели (нет model_output)");
  return parseProjectJson(text);
}

/**
 * Агент: промпт → Interaction (search/url/code_exec) → JSON проекта → Docker verify → при ошибке chain previous_interaction_id.
 */
export async function runBotCodegenAgent(userPrompt: string): Promise<CodegenAgentResult> {
  const started = Date.now();
  pipelineLog("codegen", "runBotCodegenAgent start", {
    promptChars: userPrompt.length,
    maxRetries: env.CODEGEN_VERIFY_MAX_RETRIES,
    httpSmoke: env.CODEGEN_HTTP_SMOKE,
  });
  let previousInteractionId: string | undefined;
  let verifyLog = "";
  let agentStepSummary = "";
  let lastProject: GeneratedBotProject | undefined;
  let lastInteractionId = "";
  let usageOut: CodegenAgentResult["usage"];
  let capturedGeminiSteps: unknown[] | undefined;
  const maxRetries = env.CODEGEN_VERIFY_MAX_RETRIES;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const input =
      attempt === 0
        ? userPrompt
        : `${BOT_CODEGEN_SANDBOX_FIX_PREFIX}\n\n${verifyLog}\n\nПеречень файлов (пути): ${lastProject?.files.map((f) => f.path).join(", ") ?? "—"}`;

    const { interaction, durationMs: geminiMs } = await createCodegenInteraction({
      systemInstruction: BOT_CODEGEN_SYSTEM_PROMPT,
      input,
      previousInteractionId,
    });

    lastInteractionId = interaction.id;
    previousInteractionId = interaction.id;
    pipelineLog("codegen", "gemini interaction completed", {
      attempt: attempt + 1,
      interactionId: interaction.id,
      status: interaction.status,
      geminiMs,
      totalTokens: interaction.usage?.total_tokens,
    });
    agentStepSummary = summarizeInteractionSteps(interaction.steps as unknown[] | undefined);
    capturedGeminiSteps = interaction.steps as unknown[] | undefined;
    if (interaction.usage) {
      usageOut = {
        promptTokens: interaction.usage.total_input_tokens,
        candidatesTokens: interaction.usage.total_output_tokens,
        totalTokens: interaction.usage.total_tokens,
      };
    }

    lastProject = projectFromInteraction(interaction as Parameters<typeof projectFromInteraction>[0]);

    const verifyStarted = Date.now();
    const verify = await verifyPythonProjectInDocker(lastProject.files, {
      apiSmokeTests: lastProject.apiSmokeTests,
      entrypoint: lastProject.entrypoint,
    });
    verifyLog = verify.log;
    pipelineLog("codegen", "docker verify", {
      attempt: attempt + 1,
      ok: verify.ok,
      verifyMs: Date.now() - verifyStarted,
      logChars: verify.log.length,
      smokeUrls: lastProject.apiSmokeTests?.length ?? 0,
    });
    if (verify.ok) {
      pipelineLog("codegen", "runBotCodegenAgent ok", {
        verifyAttempts: attempt + 1,
        totalMs: Date.now() - started,
      });
      return {
        project: lastProject,
        lastInteractionId,
        agentStepSummary,
        verifyLog,
        verifyAttempts: attempt + 1,
        durationMs: Date.now() - started,
        usage: usageOut,
        geminiInteractionSteps: capturedGeminiSteps,
      };
    }
  }

  pipelineLog("codegen", "runBotCodegenAgent failed after retries", {
    attempts: maxRetries,
    totalMs: Date.now() - started,
    lastLogChars: verifyLog.length,
  });
  throw new Error(
    sanitizePgText(
      `Проверка в Docker не прошла после ${maxRetries} попыток. Последний лог:\n${verifyLog.slice(0, 4000)}`
    )
  );
}

const PATCH_PREFIX = `<task_patch>
На вход подаются (1) полный актуальный JSON проекта бота BotForge и (2) текстовая инструкция владельца.
Сделай точечное изменение: сохраняй каждый нетронутый файл как есть там, где правка не нужна; не переписывай всё заново без причины. Итог — один полный обновлённый JSON того же контракта, без Markdown снаружи.
Если в инструкции просят «умные ответы» или LLM внутри бота — соблюдай раздел системного промпта про единственный разрешённый сервис и переменную BOTFORGE_GEMINI_API_KEY (без хардкода, без других провайдеров).
</task_patch>

Текущий проект (JSON):
`;

/** Дотюнинг: проект + инструкция → новый проект (+ одна попытка verify; при fail — один fix-turn). */
export async function patchGeneratedBotProject(args: {
  project: GeneratedBotProject;
  instruction: string;
  previousInteractionId?: string | null;
  onInteractionPoll?: (interaction: CodegenInteractionResult) => void;
}): Promise<CodegenAgentResult> {
  const started = Date.now();
  pipelineLog("codegen", "patchGeneratedBotProject start", {
    instructionChars: args.instruction.length,
    files: args.project.files.length,
  });
  const baseInput = `${PATCH_PREFIX}${JSON.stringify(args.project)}\n\nИнструкция пользователя:\n${args.instruction}`;

  let previousInteractionId = args.previousInteractionId ?? undefined;
  let verifyLog = "";
  let agentStepSummary = "";
  let lastProject: GeneratedBotProject | undefined;
  let lastInteractionId = "";
  let usageOut: CodegenAgentResult["usage"];
  let capturedGeminiSteps: unknown[] | undefined;

  for (let attempt = 0; attempt < 2; attempt++) {
    const input =
      attempt === 0
        ? baseInput
        : `${BOT_CODEGEN_SANDBOX_FIX_PREFIX}\n\n${verifyLog}`;

    const { interaction, durationMs: geminiMs } = await createCodegenInteraction({
      systemInstruction: BOT_CODEGEN_SYSTEM_PROMPT,
      input,
      previousInteractionId,
      onInteractionUpdate: args.onInteractionPoll,
    });

    lastInteractionId = interaction.id;
    previousInteractionId = interaction.id;
    pipelineLog("codegen", "patch gemini interaction completed", {
      attempt: attempt + 1,
      interactionId: interaction.id,
      geminiMs,
    });
    agentStepSummary = summarizeInteractionSteps(interaction.steps as unknown[] | undefined);
    capturedGeminiSteps = interaction.steps as unknown[] | undefined;
    if (interaction.usage) {
      usageOut = {
        promptTokens: interaction.usage.total_input_tokens,
        candidatesTokens: interaction.usage.total_output_tokens,
        totalTokens: interaction.usage.total_tokens,
      };
    }

    lastProject = projectFromInteraction(interaction as Parameters<typeof projectFromInteraction>[0]);
    const verifyStarted = Date.now();
    const verify = await verifyPythonProjectInDocker(lastProject.files, {
      apiSmokeTests: lastProject.apiSmokeTests,
      entrypoint: lastProject.entrypoint,
    });
    verifyLog = verify.log;
    pipelineLog("codegen", "patch docker verify", {
      attempt: attempt + 1,
      ok: verify.ok,
      verifyMs: Date.now() - verifyStarted,
      logChars: verify.log.length,
    });
    if (verify.ok) {
      pipelineLog("codegen", "patchGeneratedBotProject ok", { totalMs: Date.now() - started });
      return {
        project: lastProject,
        lastInteractionId,
        agentStepSummary,
        verifyLog,
        verifyAttempts: attempt + 1,
        durationMs: Date.now() - started,
        usage: usageOut,
        geminiInteractionSteps: capturedGeminiSteps,
      };
    }
  }

  pipelineLog("codegen", "patchGeneratedBotProject failed", { totalMs: Date.now() - started });
  throw new Error(
    `После правки проверка Docker не прошла. Лог:\n${verifyLog.slice(0, 4000)}`
  );
}
