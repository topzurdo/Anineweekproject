/** Соответствует серверной проверке в hooks Better Auth (регистрация). */

const COMMON = new Set([
  "password",
  "password123",
  "qwerty",
  "12345678",
  "123456789",
  "iloveyou",
  "admin",
  "letmein",
  "welcome",
  "monkey",
  "dragon",
  "master",
  "football",
  "abc123",
  "ashley",
  "bailey",
  "shadow",
  "superman",
  "qazwsx",
  "michael",
  "jennifer",
  "jordan",
]);

const SPECIAL = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/;

export function getPasswordPolicyError(password: string, email?: string): string | null {
  const p = password ?? "";
  if (p.length < 12) return "Пароль: минимум 12 символов.";
  if (p.length > 128) return "Пароль: не более 128 символов.";
  if (!/[a-z]/.test(p)) return "Пароль: нужна хотя бы одна строчная буква.";
  if (!/[A-Z]/.test(p)) return "Пароль: нужна хотя бы одна заглавная буква.";
  if (!/[0-9]/.test(p)) return "Пароль: нужна хотя бы одна цифра.";
  if (!SPECIAL.test(p)) return "Пароль: нужен хотя бы один спецсимвол (!@#$…).";
  const local = email?.split("@")[0]?.toLowerCase().trim();
  if (local && local.length >= 3 && p.toLowerCase().includes(local)) {
    return "Пароль не должен содержать локальную часть email.";
  }
  if (COMMON.has(p.toLowerCase())) return "Этот пароль слишком распространён — выберите другой.";
  return null;
}
