import { generateObject } from "ai";
import { getModel } from "./client";
import { BOT_GENERATOR_SYSTEM_PROMPT, BOT_FIXER_SYSTEM_PROMPT } from "./system-prompt";
import { BotSpecSchema, type BotSpec } from "../schemas/bot-spec";

/**
 * Legacy BotSpec-пайплайн (Vercel AI SDK + structured output).
 * Основной поток создания бота из текста — `runBotCodegenAgent` в `codegen-agent.ts`.
 * Функции ниже используются для превью (`/api/generate`), шаблонов и ботов без `generatedProject`.
 */
function temperatureFor(kind: "generate" | "patch" | "repair"): number {
  if (kind === "repair") return 0.1;
  if (kind === "patch") return 0.2;
  return 0.4;
}

export interface GenerationResult {
  spec: BotSpec;
  rawJson: unknown;
  usage: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
  modelUsed: string;
  durationMs: number;
}

/**
 * Legacy превью: текст → BotSpec (без файлов проекта и без Docker).
 * Для полного пайплайна см. `runBotCodegenAgent`.
 */
export async function generateBotSpec(userPrompt: string): Promise<GenerationResult> {
  const startedAt = Date.now();
  const model = getModel("generator");

  const result = await generateObject({
    model,
    schema: BotSpecSchema,
    schemaName: "BotSpec",
    schemaDescription:
      "Структурированное описание Telegram-бота: сцены, обработчики событий, действия, интеграции",
    system: BOT_GENERATOR_SYSTEM_PROMPT,
    prompt: userPrompt,
    temperature: temperatureFor("generate"),
    maxRetries: 2,
  });

  return {
    spec: result.object,
    rawJson: result.object,
    usage: {
      inputTokens: result.usage.promptTokens,
      outputTokens: result.usage.completionTokens,
      totalTokens: result.usage.totalTokens,
    },
    modelUsed: model.modelId,
    durationMs: Date.now() - startedAt,
  };
}

/**
 * Применяет правку к существующему боту (дотюнинг через чат).
 *
 * Например: "добавь команду /price". Возвращает обновлённый BotSpec.
 */
export async function patchBotSpec(
  currentSpec: BotSpec,
  userInstruction: string
): Promise<GenerationResult> {
  const startedAt = Date.now();
  const model = getModel("generator");

  const fullPrompt = `Текущий BotSpec бота:
\`\`\`json
${JSON.stringify(currentSpec, null, 2)}
\`\`\`

Инструкция пользователя: ${userInstruction}

Верни обновлённый BotSpec с минимальными изменениями. Сохрани все существующие id сцен и обработчиков.`;

  const result = await generateObject({
    model,
    schema: BotSpecSchema,
    schemaName: "BotSpec",
    system: BOT_GENERATOR_SYSTEM_PROMPT,
    prompt: fullPrompt,
    temperature: temperatureFor("patch"),
    maxRetries: 2,
  });

  return {
    spec: result.object,
    rawJson: result.object,
    usage: {
      inputTokens: result.usage.promptTokens,
      outputTokens: result.usage.completionTokens,
      totalTokens: result.usage.totalTokens,
    },
    modelUsed: model.modelId,
    durationMs: Date.now() - startedAt,
  };
}

/**
 * AI-ремонт сломанного бота на основе логов.
 */
export async function repairBotSpec(
  currentSpec: BotSpec,
  errorLogs: string
): Promise<GenerationResult> {
  const startedAt = Date.now();
  const model = getModel("fixer");

  const fullPrompt = `Текущий BotSpec:
\`\`\`json
${JSON.stringify(currentSpec, null, 2)}
\`\`\`

Логи ошибок:
\`\`\`
${errorLogs.slice(-4000)}
\`\`\`

Проанализируй ошибку и верни исправленный BotSpec.`;

  const result = await generateObject({
    model,
    schema: BotSpecSchema,
    schemaName: "BotSpec",
    system: BOT_FIXER_SYSTEM_PROMPT,
    prompt: fullPrompt,
    temperature: temperatureFor("repair"),
    maxRetries: 1,
  });

  return {
    spec: result.object,
    rawJson: result.object,
    usage: {
      inputTokens: result.usage.promptTokens,
      outputTokens: result.usage.completionTokens,
      totalTokens: result.usage.totalTokens,
    },
    modelUsed: model.modelId,
    durationMs: Date.now() - startedAt,
  };
}
