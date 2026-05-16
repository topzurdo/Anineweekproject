import { createHash, randomBytes } from "crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { parseRequestSignatureHeader, verifyRequestSignature } from "./request-signature";

const TTL_MS = 120_000;
const NONCE_TTL_MS = 120_000;

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export async function mintBotMutationTicket(args: {
  userId: string;
  ip?: string;
  userAgent?: string;
}): Promise<{ plainToken: string; signingKey: string; expiresAt: Date }> {
  const plainToken = randomBytes(32).toString("base64url");
  const signingKey = randomBytes(32).toString("base64url");
  const tokenHash = sha256Hex(plainToken);
  const expiresAt = new Date(Date.now() + TTL_MS);
  await db.insert(schema.botMutationTicket).values({
    tokenHash,
    userId: args.userId,
    expiresAt,
    mintedIp: args.ip?.slice(0, 64),
    mintedUserAgent: args.userAgent?.slice(0, 512),
    signingKey,
  });
  return { plainToken, signingKey, expiresAt };
}

/**
 * Проверка HMAC канонической строки + строковая блокировка билета и одно списание.
 */
export async function verifyHmacAndConsumeBotMutationTicket(args: {
  plainToken: string;
  userId: string;
  rawBodyUtf8: string;
  replayNonceUuid: string;
  signatureHeader: string | null;
}): Promise<boolean> {
  const tokenHash = sha256Hex(args.plainToken.trim());
  const parsedSig = parseRequestSignatureHeader(args.signatureHeader);

  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${tokenHash}))`);

      const rows = await tx
        .select()
        .from(schema.botMutationTicket)
        .where(
          and(
            eq(schema.botMutationTicket.tokenHash, tokenHash),
            eq(schema.botMutationTicket.userId, args.userId),
            isNull(schema.botMutationTicket.consumedAt),
            gt(schema.botMutationTicket.expiresAt, sql`now()`)
          )
        )
        .limit(1);

      const row = rows[0];
      if (!row?.signingKey || !parsedSig) return false;

      const verified = verifyRequestSignature({
        signingKeyUtf8: row.signingKey,
        unixSecFromHeader: parsedSig.t,
        sigHexFromHeader: parsedSig.sHex,
        rawBodyUtf8: args.rawBodyUtf8,
        userId: args.userId,
        replayNonce: args.replayNonceUuid,
      });

      if (!verified) return false;

      await tx
        .update(schema.botMutationTicket)
        .set({ consumedAt: new Date(), signingKey: null })
        .where(eq(schema.botMutationTicket.id, row.id));

      return true;
    });
  } catch {
    return false;
  }
}

export async function tryInsertReplayNonce(args: {
  rawNonceUuid: string;
  userHint: string;
}): Promise<boolean> {
  const nonceHash = sha256Hex(args.rawNonceUuid.trim().toLowerCase());
  const expiresAt = new Date(Date.now() + NONCE_TTL_MS);
  try {
    await db.insert(schema.apiReplayNonce).values({
      nonceHash,
      expiresAt,
      userHint: args.userHint.slice(0, 64),
    });
    return true;
  } catch (e: unknown) {
    const code = typeof e === "object" && e && "code" in e ? String((e as { code: string }).code) : "";
    if (code === "23505") return false;
    throw e;
  }
}
