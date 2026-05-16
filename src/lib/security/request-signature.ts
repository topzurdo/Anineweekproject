import { createHash, createHmac, timingSafeEqual } from "crypto";

function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

/** Заголовок: `v1 t=<unixSec> s=<hexHmacSha256>` */
export const SIGNATURE_HEADER = "x-botforge-signature";

const SIG_RE = /^v1\s+t=(\d+)\s+s=([0-9a-f]{64})$/i;

export function parseRequestSignatureHeader(h: string | null | undefined): { t: number; sHex: string } | null {
  const v = h?.trim();
  if (!v) return null;
  const m = v.match(SIG_RE);
  if (!m) return null;
  const t = Number(m[1]);
  const sHex = m[2]!.toLowerCase();
  if (!Number.isFinite(t) || t <= 0) return null;
  return { t, sHex };
}

export function buildCanonicalV1(parts: {
  unixSec: number;
  method: string;
  path: string;
  bodySha256Hex: string;
  userId: string;
  replayNonce: string;
}): string {
  return [
    "v1",
    String(parts.unixSec),
    parts.method.toUpperCase(),
    parts.path,
    parts.bodySha256Hex,
    parts.userId,
    parts.replayNonce,
    "",
  ].join("\n");
}

/**
 * Сервер сохраняет signingKey через randomBytes(...).toString("base64url") — HMAC нужно считать
 * по тем же сырым байтам, что и Web Crypto после base64url-decode на клиенте.
 */
export function signingKeyRawFromStored(storedSigningKey: string): Buffer {
  const t = storedSigningKey.trim();
  try {
    const decoded = Buffer.from(t, "base64url");
    if (decoded.length > 0) return decoded;
  } catch {
    /* fallback */
  }
  return Buffer.from(t, "utf8");
}

function hmacSha256Hex(signingKeyRaw: Buffer, messageUtf8: string): string {
  return createHmac("sha256", signingKeyRaw).update(messageUtf8, "utf8").digest("hex");
}

/** Проверка подписи + скос часов ±clockSkewSec */
export function verifyRequestSignature(args: {
  signingKeyUtf8: string;
  unixSecFromHeader: number;
  sigHexFromHeader: string;
  rawBodyUtf8: string;
  userId: string;
  replayNonce: string;
  clockSkewSec?: number;
}): boolean {
  const skew = args.clockSkewSec ?? 120;
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - args.unixSecFromHeader) > skew) return false;

  const bodySha = sha256Hex(args.rawBodyUtf8);
  const canonical = buildCanonicalV1({
    unixSec: args.unixSecFromHeader,
    method: "POST",
    path: "/api/bots",
    bodySha256Hex: bodySha,
    userId: args.userId,
    replayNonce: args.replayNonce,
  });
  const keyRaw = signingKeyRawFromStored(args.signingKeyUtf8);
  const expectedHex = hmacSha256Hex(keyRaw, canonical);
  try {
    const a = Buffer.from(expectedHex, "hex");
    const b = Buffer.from(args.sigHexFromHeader.toLowerCase(), "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
