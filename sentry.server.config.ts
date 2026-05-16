import * as Sentry from "@sentry/nextjs";

const dsn = process.env.SENTRY_DSN?.trim();
const prod = process.env.NODE_ENV === "production";

function scrubCookiesAndAuth(event: Sentry.ErrorEvent) {
  const headers = event.request?.headers;
  if (headers && typeof headers === "object") {
    const h = headers as Record<string, unknown>;
    for (const key of Object.keys(h)) {
      const low = key.toLowerCase();
      if (low === "cookie" || low === "authorization" || low === "set-cookie") {
        h[key] = "[Redacted]";
      }
    }
  }
  return event;
}

Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  environment: process.env.NODE_ENV,
  release: process.env.SENTRY_RELEASE?.trim() || process.env.VERCEL_GIT_COMMIT_SHA?.trim(),
  tracesSampleRate: prod ? 0.06 : 1,
  profilesSampleRate: prod ? 0.05 : 0,
  /** Проект на Drizzle; Prisma-интеграция тянет @prisma/instrumentation и шумит в webpack. */
  integrations: (defaults) => defaults.filter((i) => i.name !== "Prisma"),
  beforeSend: scrubCookiesAndAuth,
});
