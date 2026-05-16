import { z } from "zod";

/** Один файл в сгенерированном Python-проекте (aiogram 3). */
export const GeneratedBotFileSchema = z.object({
  path: z.string().min(1).max(512),
  content: z.string().max(500_000),
});

/** GET-запросы для проверки в Docker (реальные URL из кода бота). */
export const ApiSmokeTestSchema = z.object({
  url: z.string().url().max(2048),
  method: z.enum(["GET"]).optional().default("GET"),
  expectedStatus: z.coerce.number().int().min(100).max(599).optional().default(200),
});

export type ApiSmokeTest = z.infer<typeof ApiSmokeTestSchema>;

export const GeneratedBotProjectSchema = z.object({
  version: z.literal("1.0"),
  name: z.string().min(1).max(200),
  description: z.string().max(4000),
  /** Кратко для UI: что сделал агент */
  summary: z.string().max(2000).optional(),
  /** Примеры команд/фраз для пользователя (обзор в UI). */
  commandExamples: z
    .array(z.string().min(1).max(300))
    .max(24)
    .nullish()
    .transform((v) => v ?? undefined),
  /**
   * Если бот ходит в HTTP API — точные URL для smoke-проверки при генерации (ping, simple/price и т.д.).
   * Должны совпадать с тем, что вызывает код (те же query-параметры).
   */
  apiSmokeTests: z
    .array(ApiSmokeTestSchema)
    .max(5)
    .nullish()
    .transform((v) => v ?? undefined),
  python: z.string().default("3.12"),
  entrypoint: z.string().default("main.py"),
  files: z.array(GeneratedBotFileSchema).min(2).max(80),
});

export type GeneratedBotFile = z.infer<typeof GeneratedBotFileSchema>;
export type GeneratedBotProject = z.infer<typeof GeneratedBotProjectSchema>;

const REQUIRED_PATHS = new Set(["main.py", "requirements.txt", "README.md"]);

export function assertRequiredProjectPaths(project: GeneratedBotProject): void {
  const paths = new Set(project.files.map((f) => f.path.replace(/\\/g, "/")));
  for (const req of REQUIRED_PATHS) {
    if (!paths.has(req)) {
      throw new Error(`В проекте отсутствует обязательный файл: ${req}`);
    }
  }
}

/** JSON Schema для Gemini Interactions `response_format` (application/json). */
export const GENERATED_BOT_PROJECT_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["version", "name", "description", "python", "entrypoint", "files"],
  properties: {
    version: { type: "string", enum: ["1.0"] },
    name: { type: "string", description: "Human-readable bot name" },
    description: { type: "string" },
    summary: { type: "string", description: "Short summary of what the bot does" },
    commandExamples: {
      type: "array",
      maxItems: 24,
      items: { type: "string", maxLength: 300 },
      description: "Example user commands or phrases for the bot",
    },
    apiSmokeTests: {
      type: "array",
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["url"],
        properties: {
          url: { type: "string", maxLength: 2048, description: "Full URL the bot will request (GET)" },
          method: { type: "string", enum: ["GET"] },
          expectedStatus: { type: "integer", minimum: 100, maximum: 599 },
        },
      },
      description: "HTTP GET smoke tests — same URLs as in bot code",
    },
    python: { type: "string", description: "Python version e.g. 3.12" },
    entrypoint: { type: "string", description: "Entry module, usually main.py" },
    files: {
      type: "array",
      minItems: 2,
      maxItems: 80,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["path", "content"],
        properties: {
          path: { type: "string" },
          content: { type: "string" },
        },
      },
    },
  },
};
