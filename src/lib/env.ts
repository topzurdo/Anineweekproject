import { z } from "zod";

/** В .env часто оставляют `KEY=` — для опциональных полей это эквивалентно отсутствию ключа. */
function emptyEnvToUndefined<S extends z.ZodTypeAny>(schema: S) {
  return z.preprocess((v: unknown) => (v === "" ? undefined : v), schema);
}

const DOCKER_UNIX_DEFAULT = "/var/run/docker.sock";
/** Docker Desktop (Windows): не Unix-сокет. */
const DOCKER_WINDOWS_PIPE = "//./pipe/docker_engine";

function resolveDockerSocket(raw: string | undefined): string {
  const trimmed = raw?.trim();
  const onWin = process.platform === "win32";

  if (!trimmed) {
    return onWin ? DOCKER_WINDOWS_PIPE : DOCKER_UNIX_DEFAULT;
  }
  if (onWin && (trimmed === DOCKER_UNIX_DEFAULT || trimmed === "\\var\\run\\docker.sock")) {
    return DOCKER_WINDOWS_PIPE;
  }
  return trimmed;
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  BETTER_AUTH_SECRET: z.string().min(16, "BETTER_AUTH_SECRET must be at least 16 chars"),
  BETTER_AUTH_URL: z.string().url().default("http://localhost:3000"),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),

  REDIS_URL: z.string().default("redis://localhost:6379"),

  /** Gemini / Google AI Studio (https://aistudio.google.com/apikey). Алиас: GOOGLE_GENERATIVE_AI_API_KEY. */
  GEMINI_API_KEY: z.string().optional(),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().optional(),
  /**
   * Модель для Vercel AI SDK (шаблоны legacy / вспомогательные generateObject).
   * Агент генерации кода использует AI_MODEL_INTERACTIONS (Interactions API).
   */
  AI_MODEL_GENERATOR: z.string().default("gemini-3-flash-preview"),
  /** Ремонт BotSpec (legacy) — более «тяжёлая» модель. */
  AI_MODEL_FIXER: z.string().default("gemini-3.1-pro-preview"),
  /** Gemini Interactions API: google_search, code_execution, structured output */
  AI_MODEL_INTERACTIONS: z.string().default("gemini-3-flash-preview"),
  /** Ревизия API Interactions (заголовок Api-Revision): см. доку Gemini */
  GEMINI_INTERACTIONS_API_REVISION: z.string().default("2026-05-20"),

  YOOKASSA_SHOP_ID: z.string().optional(),
  YOOKASSA_SECRET_KEY: z.string().optional(),
  YOOKASSA_WEBHOOK_SECRET: z.string().optional(),

  DOCKER_SOCKET: z.string().optional().transform((v) => resolveDockerSocket(v)),
  /** Образ для legacy deployBot (устар.). Запуск кода — BOT_RUN_PYTHON_IMAGE. */
  SANDBOX_BOT_IMAGE: z.string().default("botforge/bot-runtime:latest"),
  /**
   * Docker network для runtime-ботов. Пусто = сеть по умолчанию (bridge), иначе ошибка, если сеть не создана.
   * Для изоляции: `docker network create botforge-sandbox` и задать имя здесь.
   */
  SANDBOX_NETWORK: z.string().default(""),
  /** gVisor runsc (часто недоступен на Docker Desktop). Включайте только если runtime установлен. */
  SANDBOX_USE_RUNSC: emptyEnvToUndefined(
    z
      .enum(["1", "0", "true", "false"])
      .optional()
      .transform((v) => v === "1" || v === "true")
  ),
  /** Образ для запуска сгенерированных ботов: pip + python main.py. */
  BOT_RUN_PYTHON_IMAGE: z.string().default("python:3.12-slim"),
  SANDBOX_MAX_MEMORY_MB: z.coerce.number().default(256),
  SANDBOX_MAX_CPU: z.coerce.number().default(0.5),

  WEBHOOK_BASE_URL: z.string().default("http://localhost:3001"),
  WEBHOOK_PUBLIC_DOMAIN: z.string().default("botforge.localhost"),

  /** Образ для проверки сгенерированного Python (pip + compileall). */
  GEMINI_VERIFY_PYTHON_IMAGE: z.string().default("python:3.12-slim"),
  /** Пропустить Docker-проверку (локальная разработка без Docker). */
  CODEGEN_SKIP_DOCKER: emptyEnvToUndefined(
    z
      .enum(["1", "0", "true", "false"])
      .optional()
      .transform((v) => v === "1" || v === "true")
  ),
  /** Макс. итераций: отчёт sandbox → повторный interaction. */
  CODEGEN_VERIFY_MAX_RETRIES: z.coerce.number().min(1).max(8).default(4),
  /** После синтаксиса — GET по URL из apiSmokeTests в JSON проекта (нужен выход в интернет из контейнера). */
  CODEGEN_HTTP_SMOKE: emptyEnvToUndefined(
    z
      .enum(["1", "0", "true", "false"])
      .optional()
      .transform((v) => v !== "0" && v !== "false")
  ),
  /** Отдельный секрет для AES-256-GCM токенов Telegram (опционально). Иначе ключ из BETTER_AUTH_SECRET. */
  BOT_TOKEN_ENCRYPTION_KEY: z.string().optional(),
  /** Cloudflare Turnstile — серверная проверка (опционально). */
  TURNSTILE_SECRET_KEY: z.string().optional(),
  /**
   * В production без TURNSTILE_SECRET_KEY генерация ботов по умолчанию запрещена.
   * Временно: `BOT_ALLOW_CREATE_WITHOUT_TURNSTILE=1`, пока не подключили домен/Turnstile.
   */
  BOT_ALLOW_CREATE_WITHOUT_TURNSTILE: emptyEnvToUndefined(
    z
      .enum(["1", "0", "true", "false"])
      .optional()
      .transform((v) => v === "1" || v === "true")
  ),
  /** Канонический хост для HSTS в production (без схемы), например app.example.com */
  APP_CANONICAL_HOST: z.string().optional(),
  /**
   * Асинхронное создание бота через BullMQ (нужен REDIS_URL + отдельный процесс `npm run worker:bot-create`).
   * На чистом Vercel без воркера оставляйте выключено.
   */
  BOT_CREATE_USE_QUEUE: emptyEnvToUndefined(
    z
      .enum(["1", "0", "true", "false"])
      .optional()
      .transform((v) => v === "1" || v === "true")
  ),
  /**
   * Дополнительные доверенные origins для CSRF-проверки мутаций (через запятую), например превью Vercel.
   * Также см. VERCEL_URL и NEXT_PUBLIC_APP_URL в middleware.
   */
  EXTRA_ALLOWED_ORIGINS: z.string().optional(),
  /** Экспериментальный POST /api/bots/deep-research; без флага — 404. */
  FEATURE_DEEP_RESEARCH_ENABLED: emptyEnvToUndefined(
    z
      .enum(["1", "0", "true", "false"])
      .optional()
      .transform((v) => v === "1" || v === "true")
  ),
}).transform((d) => ({
  ...d,
  geminiApiKey: (d.GEMINI_API_KEY ?? d.GOOGLE_GENERATIVE_AI_API_KEY ?? "").trim(),
  featureDeepResearchEnabled: d.FEATURE_DEEP_RESEARCH_ENABLED === true,
}));

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    if (process.env.NODE_ENV === "production") {
      console.error("❌ Invalid environment variables:", parsed.error.flatten().fieldErrors);
      throw new Error("Invalid environment variables");
    }
    console.warn(
      "⚠️  Environment variables not fully configured (dev mode):",
      parsed.error.flatten().fieldErrors
    );
    return envSchema.parse({
      ...process.env,
      DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:5433/botforge",
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? "dev-secret-please-change-in-production-min-16",
    });
  }
  return parsed.data;
}

export const env = loadEnv();
