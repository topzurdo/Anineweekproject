import Redis from "ioredis";
import { env } from "./env";
import { serviceLog } from "./service-log";

type MemEntry = { count: number; resetAt: number };

const mem = new Map<string, MemEntry>();

/** Один раз за процесс: Redis недоступен, лимиты на in-memory (не подходит для нескольких инстансов). */
let memoryFallbackWarned = false;

let redisClient: Redis | null = null;

function getRedis(): Redis | null {
  if (!redisClient) {
    try {
      redisClient = new Redis(env.REDIS_URL, {
        lazyConnect: true,
        maxRetriesPerRequest: 2,
        enableOfflineQueue: false,
      });
    } catch {
      return null;
    }
  }
  return redisClient;
}

async function redisIncr(key: string, windowSec: number): Promise<number | null> {
  const r = getRedis();
  if (!r) return null;
  try {
    if (r.status === "wait" || r.status === "end") {
      await r.connect().catch(() => {});
    }
    const n = await r.incr(key);
    if (n === 1) await r.expire(key, windowSec);
    return n;
  } catch {
    return null;
  }
}

function memoryIncr(key: string, windowSec: number): number {
  const now = Date.now();
  const cur = mem.get(key);
  if (!cur || now >= cur.resetAt) {
    mem.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    return 1;
  }
  cur.count += 1;
  return cur.count;
}

export type RateLimitResult =
  | { ok: true }
  | { ok: false; retryAfterSec: number };

export async function rateLimitConsume(args: {
  key: string;
  limit: number;
  windowSec: number;
}): Promise<RateLimitResult> {
  const redisKey = `rl:${args.key}`;
  const n = await redisIncr(redisKey, args.windowSec);
  if (n === null && !memoryFallbackWarned && env.NODE_ENV === "production") {
    memoryFallbackWarned = true;
    serviceLog("infra", "rate_limit_redis_unavailable_using_memory", {
      hint: "Несколько реплик без общего Redis дадут расхождение лимитов; проверьте REDIS_URL.",
    });
  }
  const count = n ?? memoryIncr(redisKey, args.windowSec);
  if (count > args.limit) {
    const r = getRedis();
    let retryAfterSec = args.windowSec;
    if (r && n !== null) {
      try {
        const ttl = await r.ttl(redisKey);
        if (ttl > 0) retryAfterSec = ttl;
      } catch {
        /* */
      }
    } else {
      const e = mem.get(redisKey);
      if (e) retryAfterSec = Math.max(1, Math.ceil((e.resetAt - Date.now()) / 1000));
    }
    return { ok: false, retryAfterSec };
  }
  return { ok: true };
}

const IDEM_PREFIX = "idem:";

export async function idempotencyGet(userId: string, route: string, idemKey: string): Promise<string | null> {
  const r = getRedis();
  if (!r) return null;
  const k = `${IDEM_PREFIX}${route}:${userId}:${idemKey}`;
  try {
    if (r.status === "wait" || r.status === "end") await r.connect().catch(() => {});
    return await r.get(k);
  } catch {
    return null;
  }
}

export async function idempotencySet(
  userId: string,
  route: string,
  idemKey: string,
  value: string,
  ttlSec: number
): Promise<void> {
  const r = getRedis();
  if (!r) return;
  const k = `${IDEM_PREFIX}${route}:${userId}:${idemKey}`;
  try {
    if (r.status === "wait" || r.status === "end") await r.connect().catch(() => {});
    await r.setex(k, ttlSec, value);
  } catch {
    /* ignore */
  }
}

export function clientIpFromRequest(req: Request): string {
  const xf = req.headers.get("x-forwarded-for");
  if (xf) {
    const first = xf.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp?.trim()) return realIp.trim().slice(0, 64);
  return "unknown";
}
