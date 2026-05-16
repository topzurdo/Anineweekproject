/** Заголовок для плагина captcha Better Auth (Cloudflare Turnstile). */
export function turnstileFetchHeaders(token: string): HeadersInit | undefined {
  const t = token.trim();
  if (!t) return undefined;
  return { "x-captcha-response": t };
}
