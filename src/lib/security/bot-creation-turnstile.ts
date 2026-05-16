import { env } from "../env";
import { verifyTurnstileToken } from "../turnstile";

/**
 * В production без секрета Turnstile генерация недоступна, пока не задан BOT_ALLOW_CREATE_WITHOUT_TURNSTILE.
 * В development секрет опционален (удобнее локально).
 */
export async function gateTurnstileForBotCreation(turnstileToken: string | undefined): Promise<{
  ok: boolean;
  status: number;
  message: string;
}> {
  const hasSecret = Boolean(env.TURNSTILE_SECRET_KEY?.trim());

  if (hasSecret) {
    const ok = await verifyTurnstileToken(turnstileToken);
    return ok
      ? { ok: true, status: 200, message: "" }
      : { ok: false, status: 403, message: "Проверка безопасности (Turnstile) не пройдена." };
  }

  if (env.NODE_ENV === "production" && !env.BOT_ALLOW_CREATE_WITHOUT_TURNSTILE) {
    return {
      ok: false,
      status: 503,
      message:
        "Создание ботов временно недоступно: настройте Cloudflare Turnstile (или BOT_ALLOW_CREATE_WITHOUT_TURNSTILE для переходного периода).",
    };
  }

  return { ok: true, status: 200, message: "" };
}
