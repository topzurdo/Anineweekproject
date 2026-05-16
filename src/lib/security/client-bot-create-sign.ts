/** Подпись канонической строки (Web Crypto); совпадает с `request-signature` на сервере. */

function base64UrlToBytes(input: string): Uint8Array {
  const padLen = (4 - (input.length % 4)) % 4;
  const pad = "=".repeat(padLen);
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function sha256HexUtf8(message: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(message));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacSha256HexFromBase64UrlKey(keyBase64Url: string, canonical: string): Promise<string> {
  const rawCopy = base64UrlToBytes(keyBase64Url);
  const keyBytes = new Uint8Array(rawCopy);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function buildCanonicalV1(parts: {
  unixSec: number;
  method: string;
  path: string;
  bodySha256Hex: string;
  userId: string;
  replayNonce: string;
}): string {
  return ["v1", String(parts.unixSec), parts.method.toUpperCase(), parts.path, parts.bodySha256Hex, parts.userId, parts.replayNonce, ""].join(
    "\n"
  );
}

export async function signBotForgeCreateBody(args: {
  signingKeyBase64Url: string;
  rawBodyUtf8: string;
  userId: string;
  replayNonce: string;
  unixSec?: number;
}): Promise<string> {
  const unixSec = args.unixSec ?? Math.floor(Date.now() / 1000);
  const bodySha = await sha256HexUtf8(args.rawBodyUtf8);
  const canonical = buildCanonicalV1({
    unixSec,
    method: "POST",
    path: "/api/bots",
    bodySha256Hex: bodySha,
    userId: args.userId,
    replayNonce: args.replayNonce,
  });
  const s = await hmacSha256HexFromBase64UrlKey(args.signingKeyBase64Url, canonical);
  return `v1 t=${unixSec} s=${s}`;
}
