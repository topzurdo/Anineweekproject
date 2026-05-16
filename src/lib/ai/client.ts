import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { env } from "../env";
import { geminiModels } from "./models";
import type { LanguageModelV1 } from "ai";

/**
 * Единственный AI-провайдер: прямой Gemini API (Google AI Studio).
 * Для агентной генерации кода см. @/lib/ai/gemini-interactions и Interactions API.
 */

type ModelKind = "generator" | "fixer";

function getModelId(kind: ModelKind): string {
  return kind === "generator" ? geminiModels.generator : geminiModels.fixer;
}

export function getModel(kind: ModelKind = "generator"): LanguageModelV1 {
  const apiKey = env.geminiApiKey;
  if (!apiKey) {
    throw new Error("Укажите GEMINI_API_KEY или GOOGLE_GENERATIVE_AI_API_KEY в .env.local");
  }
  const google = createGoogleGenerativeAI({ apiKey });
  const modelId = getModelId(kind).replace(/^google\//, "");
  return google(modelId);
}

export function getProviderInfo() {
  return {
    provider: "google" as const,
    generator: geminiModels.generator,
    fixer: geminiModels.fixer,
    interactions: geminiModels.interactions,
  };
}
