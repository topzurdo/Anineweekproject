/** Лимит длины поля instruction для POST /api/bots/[id]/patch (символы после trim). */
export const MAX_BOT_PATCH_INSTRUCTION_CHARS = 24_000;

/** Единый верхний порог длинного пользовательского текста (чат-патчи и превью генерации BotSpec). */
export const USER_PROMPT_MAX_CHARS = MAX_BOT_PATCH_INSTRUCTION_CHARS;
