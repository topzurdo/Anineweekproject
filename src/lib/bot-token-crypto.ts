import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "crypto";
import { env } from "./env";

const SALT = "botforge-v1-bot-token";

function keyFromAuthSecret(): Buffer {
  return scryptSync(env.BETTER_AUTH_SECRET, SALT, 32);
}

/** Отдельный секрет в env — иначе ключ выводится из BETTER_AUTH_SECRET (как раньше). */
function keyFromBotEncryptionEnv(): Buffer | null {
  const raw = env.BOT_TOKEN_ENCRYPTION_KEY?.trim();
  if (!raw) return null;
  return createHash("sha256").update(raw, "utf8").digest();
}

function primaryEncryptKey(): Buffer {
  return keyFromBotEncryptionEnv() ?? keyFromAuthSecret();
}

function decryptWithKey(stored: string, key: Buffer): string {
  const buf = Buffer.from(stored, "base64url");
  if (buf.length < 28) throw new Error("Неверный формат сохранённого токена");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function encryptBotToken(plaintext: string): string {
  const key = primaryEncryptKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plaintext.trim(), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64url");
}

export function decryptBotToken(stored: string): string {
  try {
    return decryptWithKey(stored, primaryEncryptKey());
  } catch {
    if (keyFromBotEncryptionEnv()) {
      try {
        return decryptWithKey(stored, keyFromAuthSecret());
      } catch {
        /* fall through */
      }
    }
    throw new Error("Не удалось расшифровать токен");
  }
}

export function looksLikeTelegramBotToken(s: string): boolean {
  const t = s.trim();
  return /^\d+:[A-Za-z0-9_-]{25,128}$/.test(t);
}
