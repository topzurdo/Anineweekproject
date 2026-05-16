/**
 * PostgreSQL text / varchar не допускает NUL (0x00). Логи Docker и бинарные буферы часто
 * дают `\0`, из‑за чего INSERT падает с 22021.
 */
export function sanitizePgText(s: string, maxLength = 32_000): string {
  return s.replace(/\0/g, "").slice(0, maxLength);
}
