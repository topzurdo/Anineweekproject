import { Queue } from "bullmq";
import Redis from "ioredis";
import { env } from "@/lib/env";

const connection =
  env.BOT_CREATE_USE_QUEUE && env.REDIS_URL?.trim()
    ? new Redis(env.REDIS_URL, {
        maxRetriesPerRequest: null,
        enableOfflineQueue: false,
        lazyConnect: true,
      })
    : null;

let queue: Queue | null = null;

export function isBotCreateQueueEnabled(): boolean {
  return Boolean(env.BOT_CREATE_USE_QUEUE && connection);
}

export function getBotCreateQueue(): Queue | null {
  if (!isBotCreateQueueEnabled() || !connection) return null;
  if (!queue) {
    queue = new Queue<{ jobRowId: string }>("botforge-bot-create", { connection });
  }
  return queue;
}

export async function enqueueBotCreateJob(jobRowId: string): Promise<boolean> {
  const q = getBotCreateQueue();
  if (!q) return false;
  try {
    await q.add(
      "create",
      { jobRowId },
      { jobId: jobRowId, removeOnComplete: { count: 500 }, removeOnFail: { count: 200 } }
    );
    return true;
  } catch (e) {
    console.warn("[bot-create-queue] enqueue failed, falling back to sync:", e);
    return false;
  }
}
