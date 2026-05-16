import type { ApiSmokeTest } from "../schemas/generated-bot-project";

/** URL, которые наш verify дергает одним анонимным GET — здесь должны давать успех без API-ключа. */
export function isBlockedAnonymousSmokeHostOrUrl(raw: string): boolean {
  const u = raw.trim();
  if (!u) return true;
  if (/generativelanguage\.googleapis\.com/i.test(u)) return true;
  try {
    const parsed = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`);
    const host = parsed.hostname.toLowerCase();
    if (host === "generativelanguage.googleapis.com") return true;
    return false;
  } catch {
    return false;
  }
}

export function filterApiSmokeTestsForAnonymousGet(tests: ApiSmokeTest[] | undefined): ApiSmokeTest[] | undefined {
  if (tests === undefined || tests.length === 0) return tests;
  const kept = tests.filter((t) => t?.url && typeof t.url === "string" && !isBlockedAnonymousSmokeHostOrUrl(t.url));
  return kept.length === tests.length ? tests : kept;
}
