import * as Sentry from "@sentry/nextjs";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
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
  release: process.env.NEXT_PUBLIC_SENTRY_RELEASE?.trim() || process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA?.trim(),
  tracesSampleRate: prod ? 0.06 : 1,
  beforeSend: scrubCookiesAndAuth,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
