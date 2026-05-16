/**
 * Дополнительная защита от CSRF для cookie-сессий: если браузер присылает Origin,
 * он должен совпадать с доверенными origins приложения.
 * Внешние webhooks и OAuth остаются без проверки.
 */

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function isApiMutationMethod(method: string): boolean {
  return MUTATION_METHODS.has(method);
}

/** Проверять Origin только для этих путей (остальное — webhook’и, OAuth и т.д.). */
export function shouldCheckOriginForApiPath(pathname: string): boolean {
  if (!pathname.startsWith("/api/")) return false;
  if (
    pathname.startsWith("/api/billing/webhook") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/health")
  ) {
    return false;
  }
  return true;
}

/** Обновляет set origins из текущих env (без импорта тяжёлого env.ts в Edge). */
export function buildAllowedOriginsFromProcessEnv(): Set<string> {
  const set = new Set<string>();
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  try {
    set.add(new URL(base).origin);
  } catch {
    /* */
  }
  const extra = process.env.EXTRA_ALLOWED_ORIGINS?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const o of extra ?? []) {
    try {
      set.add(new URL(o).origin);
    } catch {
      /* */
    }
  }
  if (process.env.VERCEL_URL) {
    try {
      set.add(`https://${process.env.VERCEL_URL}`);
    } catch {
      /* */
    }
  }
  return set;
}

export function isOriginAllowedForMutation(origin: string | null, allowed: Set<string>): boolean {
  if (!origin?.trim()) return true;
  return allowed.has(origin.trim());
}
