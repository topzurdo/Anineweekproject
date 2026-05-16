/**
 * Отдельный процесс BullMQ для фонового создания ботов.
 *
 * Запуск: BOT_CREATE_USE_QUEUE=1 REDIS_URL=... DATABASE_URL=... npm run worker:bot-create
 * Также нужны Gemini и прочие env, как у Next (BETTER_AUTH_SECRET не нужен воркеру).
 */
import { Worker } from "bullmq";
import Redis from "ioredis";
import { eq } from "drizzle-orm";

import { executeBotCreation } from "@/lib/bots/execute-bot-creation";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { idempotencySet } from "@/lib/rate-limit";

const redisUrl = env.REDIS_URL?.trim();
if (!redisUrl) {
  console.error("[bot-create-worker] REDIS_URL is required.");
  process.exit(1);
}

const connection = new Redis(redisUrl, {
  maxRetriesPerRequest: null,
  enableOfflineQueue: false,
});

const worker = new Worker<{ jobRowId: string }>(
  "botforge-bot-create",
  async (job) => {
    const jobRowId = job.data.jobRowId;
    const rows = await db.select().from(schema.botCreationJob).where(eq(schema.botCreationJob.id, jobRowId)).limit(1);
    const jr = rows[0];
    if (!jr) {
      console.warn("[bot-create-worker] unknown job row", jobRowId);
      return;
    }

    await db
      .update(schema.botCreationJob)
      .set({ status: "processing", updatedAt: new Date() })
      .where(eq(schema.botCreationJob.id, jr.id));

    const orgRows = await db.select().from(schema.organization).where(eq(schema.organization.id, jr.organizationId)).limit(1);
    const org = orgRows[0];

    if (!org) {
      await db
        .update(schema.botCreationJob)
        .set({
          status: "failed",
          errorMessage: "Organization not found.",
          updatedAt: new Date(),
        })
        .where(eq(schema.botCreationJob.id, jr.id));
      return;
    }

    const promptTrimmed = jr.payload.prompt ?? "";
    const exec = await executeBotCreation(org, {
      userId: jr.userId,
      promptTrimmed,
      templateId: jr.payload.templateId,
      name: jr.payload.name,
    });

    if (!exec.ok) {
      await db
        .update(schema.botCreationJob)
        .set({
          status: "failed",
          errorMessage: exec.error.slice(0, 8000),
          updatedAt: new Date(),
        })
        .where(eq(schema.botCreationJob.id, jr.id));
      return;
    }

    const idemKey = jr.payload.idempotencyKey ?? null;
    if (idemKey && idemKey.length > 0 && idemKey.length <= 200) {
      await idempotencySet(jr.userId, "POST /api/bots", idemKey, JSON.stringify(exec.responsePayload), 3600);
    }

    await db
      .update(schema.botCreationJob)
      .set({
        status: "succeeded",
        result: exec.responsePayload as unknown as Record<string, unknown>,
        updatedAt: new Date(),
      })
      .where(eq(schema.botCreationJob.id, jr.id));
  },
  {
    connection,
    concurrency: 2,
  }
);

worker.on("completed", (j) => {
  console.log("[bot-create-worker] completed job", j.id);
});

worker.on("failed", (j, err) => {
  console.error("[bot-create-worker] failed job", j?.data?.jobRowId, err);
});

process.on("SIGINT", async () => {
  await worker.close();
  await connection.quit();
  process.exit(0);
});

console.log("[bot-create-worker] listening on queue botforge-bot-create …");
