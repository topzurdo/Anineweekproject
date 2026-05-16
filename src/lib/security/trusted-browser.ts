import { env } from "../env";
import { BOTFORGE_WEB_CLIENT_MARKER } from "./botforge-client-marker";

export { BOTFORGE_WEB_CLIENT_MARKER };

const CLIENT_HEADER = "x-botforge-client";
const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function trustedOrigins(): Set<string> {
  const set = new Set<string>();
  for (const raw of [env.NEXT_PUBLIC_APP_URL, env.BETTER_AUTH_URL]) {
    try {
      set.add(new URL(raw).origin);
    } catch {
      /* */
    }
  }
  return set;
}

export function assertTrustedBrowserMutation(req: Request): NextLikeError | null {
  if (req.headers.get(CLIENT_HEADER)?.trim() !== BOTFORGE_WEB_CLIENT_MARKER) {
    return { status: 403, message: "Отклонено: отсутствует заголовок клиента." };
  }

  if (env.NODE_ENV !== "production") {
    return null;
  }

  const allowed = trustedOrigins();
  const origin = req.headers.get("origin")?.trim();
  const referer = req.headers.get("referer")?.trim();

  if (!origin && !referer) {
    return { status: 403, message: "Отклонено: недостаточный контекст браузера (Origin/Referer)." };
  }

  if (origin) {
    if (!allowed.has(origin)) {
      return { status: 403, message: "Отклонено: недоверенный Origin." };
    }
    return null;
  }

  try {
    const refOrigin = new URL(referer!).origin;
    if (!allowed.has(refOrigin)) {
      return { status: 403, message: "Отклонено: недоверенный Referer." };
    }
    return null;
  } catch {
    return { status: 403, message: "Отклонено: некорректный Referer." };
  }
}

export type NextLikeError = { status: number; message: string };

export function parseReplayNonceHeader(headerValue: string | null): NextLikeError | string {
  const v = headerValue?.trim() ?? "";
  if (!UUID_V4.test(v)) {
    return { status: 400, message: "Нужен заголовок X-BotForge-Replay-Nonce (UUID v4)." };
  }
  return v;
}
