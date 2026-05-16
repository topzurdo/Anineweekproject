import { z } from "zod";

/**
 * BotSpec — структурированное описание бота, которое возвращает AI и которое
 * детерминированный код-генератор превращает в Python-проект на aiogram 3.
 *
 * AI НЕ пишет код напрямую. AI описывает структуру.
 * Это решает: ботов не работающих с 1 раза, перерасход токенов, AI-инъекции.
 */

export const TextBlockSchema = z.object({
  type: z.literal("text"),
  text: z.string().min(1).max(4000),
  parseMode: z.enum(["plain", "html", "markdown"]).default("plain"),
});

export const PhotoBlockSchema = z.object({
  type: z.literal("photo"),
  url: z.string().url().optional(),
  fileId: z.string().optional(),
  caption: z.string().max(1024).optional(),
});

export const VideoBlockSchema = z.object({
  type: z.literal("video"),
  url: z.string().url().optional(),
  fileId: z.string().optional(),
  caption: z.string().max(1024).optional(),
});

export const AudioBlockSchema = z.object({
  type: z.literal("audio"),
  url: z.string().url().optional(),
  fileId: z.string().optional(),
  caption: z.string().max(1024).optional(),
});

export const VideoNoteBlockSchema = z.object({
  type: z.literal("video_note"),
  url: z.string().url().optional(),
  fileId: z.string().optional(),
});

export const StickerBlockSchema = z.object({
  type: z.literal("sticker"),
  fileId: z.string(),
});

export const DocumentBlockSchema = z.object({
  type: z.literal("document"),
  url: z.string().url().optional(),
  fileId: z.string().optional(),
  caption: z.string().max(1024).optional(),
});

export const KeyboardButtonSchema = z.object({
  text: z.string().min(1).max(64),
  callbackData: z.string().max(64).optional(),
  url: z.string().url().optional(),
  switchInlineQuery: z.string().optional(),
});

export const InlineKeyboardBlockSchema = z.object({
  type: z.literal("inline_keyboard"),
  rows: z.array(z.array(KeyboardButtonSchema).min(1).max(8)).min(1).max(20),
});

export const ReplyKeyboardBlockSchema = z.object({
  type: z.literal("reply_keyboard"),
  rows: z.array(z.array(z.string().min(1).max(64)).min(1).max(8)).min(1).max(20),
  resize: z.boolean().default(true),
  oneTime: z.boolean().default(false),
});

export const ContentBlockSchema = z.discriminatedUnion("type", [
  TextBlockSchema,
  PhotoBlockSchema,
  VideoBlockSchema,
  AudioBlockSchema,
  VideoNoteBlockSchema,
  StickerBlockSchema,
  DocumentBlockSchema,
  InlineKeyboardBlockSchema,
  ReplyKeyboardBlockSchema,
]);

export type ContentBlock = z.infer<typeof ContentBlockSchema>;

/** Action — что бот делает в ответ на событие */
export const SendMessageActionSchema = z.object({
  type: z.literal("send"),
  blocks: z.array(ContentBlockSchema).min(1).max(10),
});

export const SaveToStorageActionSchema = z.object({
  type: z.literal("save_to_storage"),
  key: z.string(),
  valueFrom: z.enum(["last_message", "user_id", "username", "full_name", "phone"]),
});

export const HttpRequestActionSchema = z.object({
  type: z.literal("http_request"),
  url: z.string().url(),
  method: z.enum(["GET", "POST", "PUT", "DELETE"]).default("POST"),
  headers: z.record(z.string()).optional(),
  bodyTemplate: z.string().optional(),
});

export const SheetsAppendActionSchema = z.object({
  type: z.literal("sheets_append"),
  spreadsheetId: z.string(),
  sheetName: z.string().default("Лист1"),
  columns: z.array(z.string()),
});

export const GotoSceneActionSchema = z.object({
  type: z.literal("goto_scene"),
  sceneId: z.string(),
});

export const AskQuestionActionSchema = z.object({
  type: z.literal("ask"),
  question: z.string(),
  storeAs: z.string(),
  validation: z.enum(["any", "email", "phone", "number"]).default("any"),
});

export const PaymentActionSchema = z.object({
  type: z.literal("yookassa_payment"),
  amountRub: z.number().positive(),
  description: z.string(),
  returnUrl: z.string().url().optional(),
});

export const AiAnswerActionSchema = z.object({
  type: z.literal("ai_answer"),
  systemPrompt: z.string(),
  useFaqFile: z.boolean().default(false),
  temperature: z.number().min(0).max(2).default(0.7),
});

export const ActionSchema = z.discriminatedUnion("type", [
  SendMessageActionSchema,
  SaveToStorageActionSchema,
  HttpRequestActionSchema,
  SheetsAppendActionSchema,
  GotoSceneActionSchema,
  AskQuestionActionSchema,
  PaymentActionSchema,
  AiAnswerActionSchema,
]);

export type Action = z.infer<typeof ActionSchema>;

/** Trigger — событие, которое запускает действия */
export const TriggerSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("command"), command: z.string().regex(/^[a-z0-9_]+$/) }),
  z.object({ type: z.literal("text_exact"), text: z.string() }),
  z.object({ type: z.literal("text_contains"), keywords: z.array(z.string()).min(1) }),
  z.object({ type: z.literal("callback_query"), data: z.string() }),
  z.object({ type: z.literal("any_text") }),
  z.object({ type: z.literal("photo") }),
  z.object({ type: z.literal("contact") }),
  z.object({ type: z.literal("location") }),
]);

export type Trigger = z.infer<typeof TriggerSchema>;

export const HandlerSchema = z.object({
  id: z.string(),
  description: z.string().optional(),
  trigger: TriggerSchema,
  actions: z.array(ActionSchema).min(1).max(15),
  sceneRestriction: z.string().optional(),
});

export type Handler = z.infer<typeof HandlerSchema>;

export const SceneSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  entryActions: z.array(ActionSchema).optional(),
  handlers: z.array(HandlerSchema).default([]),
});

export type Scene = z.infer<typeof SceneSchema>;

export const StorageSchema = z.object({
  kind: z.enum(["sqlite", "postgres", "google_sheets", "memory"]).default("sqlite"),
  schema: z
    .array(
      z.object({
        name: z.string(),
        columns: z.array(
          z.object({
            name: z.string(),
            type: z.enum(["text", "number", "boolean", "date"]),
          })
        ),
      })
    )
    .default([]),
});

export const IntegrationConfigSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("yookassa"),
    shopIdRef: z.string().describe("Ссылка на env-переменную с shop id"),
    secretKeyRef: z.string(),
  }),
  z.object({
    kind: z.literal("google_sheets"),
    spreadsheetId: z.string(),
    serviceAccountRef: z.string().describe("env name for SA JSON"),
  }),
  z.object({
    kind: z.literal("http_webhook"),
    targetUrl: z.string().url(),
    secret: z.string().optional(),
  }),
  z.object({
    kind: z.literal("openai_chat"),
    apiKeyRef: z.string(),
    model: z.string().default("gpt-4o-mini"),
  }),
]);

export type Integration = z.infer<typeof IntegrationConfigSchema>;

export const BotSpecSchema = z.object({
  version: z.literal("1.0"),
  name: z.string().min(1).max(120),
  description: z.string().min(1).max(500),
  category: z.enum([
    "faq",
    "lead_gen",
    "shop",
    "booking",
    "support",
    "notification",
    "ai_assistant",
    "custom",
  ]),
  channel: z.literal("telegram"),
  defaultScene: z.string().default("main"),
  scenes: z.array(SceneSchema).min(1),
  storage: StorageSchema,
  integrations: z.array(IntegrationConfigSchema).default([]),
  envVars: z
    .array(
      z.object({
        name: z.string().regex(/^[A-Z_][A-Z0-9_]*$/),
        description: z.string(),
        required: z.boolean().default(true),
      })
    )
    .default([]),
});

export type BotSpec = z.infer<typeof BotSpecSchema>;

export function validateBotSpec(value: unknown):
  | { ok: true; spec: BotSpec }
  | { ok: false; errors: z.ZodIssue[] } {
  const result = BotSpecSchema.safeParse(value);
  if (result.success) return { ok: true, spec: result.data };
  return { ok: false, errors: result.error.issues };
}
