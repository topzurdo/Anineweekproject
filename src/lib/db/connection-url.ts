/**
 * На Windows `localhost` часто резолвится в `::1`, а Postgres в Docker слушает только IPv4 —
 * тогда низкоуровневый клиент может вернуть AggregateError с `code: 'EACCES'`.
 * Принудительно используем IPv4 loopback.
 */
export function resolveDatabaseUrlForClient(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname === "localhost" || u.hostname === "::1") {
      u.hostname = "127.0.0.1";
    }
    return u.toString();
  } catch {
    return url
      .replace(/^(postgres(?:ql)?:\/\/)localhost(?=[:/?#]|$)/i, (_, prefix: string) => `${prefix}127.0.0.1`)
      .replace(/@localhost(?=[:/?#]|$)/i, "@127.0.0.1");
  }
}
