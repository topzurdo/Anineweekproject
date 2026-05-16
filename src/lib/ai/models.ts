import { env } from "@/lib/env";

/**
 * Имена моделей Gemini: одна точка для ссылок из кода (значения задаются в env).
 *
 * - **Vercel AI SDK** (`@ai-sdk/google`): генерация BotSpec / вспомогательные вызовы — `generator`, `fixer`.
 * - **Interactions API** (`@google/genai`): агент кодогенерации — `interactions`.
 */
export const geminiModels = {
  generator: env.AI_MODEL_GENERATOR,
  fixer: env.AI_MODEL_FIXER,
  interactions: env.AI_MODEL_INTERACTIONS,
  interactionsApiRevision: env.GEMINI_INTERACTIONS_API_REVISION,
} as const;
