import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getServerSession } from "@/lib/auth/server";
import { executeBotCreation } from "@/lib/bots/execute-bot-creation";
import { PLANS } from "@/lib/billing/plans";
import { enqueueBotCreateJob, isBotCreateQueueEnabled } from "@/lib/jobs/bot-create-queue";
import { getTemplate } from "@/lib/templates";
import {
  clientIpFromRequest,
  idempotencyGet,
  idempotencySet,
  rateLimitConsume,
} from "@/lib/rate-limit";
import { gateTurnstileForBotCreation } from "@/lib/security/bot-creation-turnstile";
import { verifyHmacAndConsumeBotMutationTicket, tryInsertReplayNonce } from "@/lib/security/bot-mutation-db";
import { SIGNATURE_HEADER } from "@/lib/security/request-signature";
import { logSecurityEvent } from "@/lib/security/security-audit";
import {
  assertTrustedBrowserMutation,
  parseReplayNonceHeader,
} from "@/lib/security/trusted-browser";
import { env } from "@/lib/env";

const MAX_JSON_BYTES = 96_000;

const riskSchema = z
  .object({
    pageEnteredAtMs: z.number().int().positive().optional(),
    interactionSignals: z.number().int().min(0).max(50_000).optional(),
    tzOffsetMin: z.number().int().min(-840).max(840).optional(),
  })
  .optional();

const bodySchema = z
  .object({
    mutationToken: z.string().trim().min(24).max(128),
    prompt: z.string().min(5).max(2000).optional(),
    templateId: z.string().min(1).max(128).optional(),
    name: z.string().max(200).optional(),
    /** Honeypot — должно быть пустым */
    website: z.string().max(256).optional(),
    turnstileToken: z.string().optional(),
    risk: riskSchema,
  })
  .refine((d) => !d.website?.trim(), { message: "Невалидный запрос", path: ["website"] })
  .refine((d) => Boolean(d.prompt?.trim() || d.templateId), {
    message: "Нужен либо prompt, либо templateId",
  });

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  }

  const idemHeader = req.headers.get("Idempotency-Key")?.trim();
  if (idemHeader && idemHeader.length <= 200) {
    const hit = await idempotencyGet(session.user.id, "POST /api/bots", idemHeader);
    if (hit) {
      try {
        return NextResponse.json(JSON.parse(hit));
      } catch {
        /* продолжаем */
      }
    }
  }

  const browserErr = assertTrustedBrowserMutation(req);
  if (browserErr) {
    logSecurityEvent({
      route: "POST /api/bots",
      action: "TRUST_BROWSER_FAIL",
      userId: session.user.id,
      ip: clientIpFromRequest(req),
      userAgent: req.headers.get("user-agent"),
      severity: "deny",
      meta: { message: browserErr.message },
    });
    return NextResponse.json({ error: browserErr.message }, { status: browserErr.status });
  }

  const replayNonceParsed = parseReplayNonceHeader(req.headers.get("x-botforge-replay-nonce"));
  if (typeof replayNonceParsed !== "string") {
    return NextResponse.json({ error: replayNonceParsed.message }, { status: replayNonceParsed.status });
  }

  const ip = clientIpFromRequest(req);

  const rlBurst = await rateLimitConsume({
    key: `post:api/bots:user:burst:${session.user.id}`,
    limit: 8,
    windowSec: 120,
  });
  if (!rlBurst.ok) {
    return NextResponse.json(
      { error: "Слишком много попыток создания. Подождите.", retryAfter: rlBurst.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rlBurst.retryAfterSec) } }
    );
  }

  const rlUser = await rateLimitConsume({
    key: `post:api/bots:user:${session.user.id}`,
    limit: 12,
    windowSec: 3600,
  });
  if (!rlUser.ok) {
    return NextResponse.json(
      { error: "Слишком много запросов. Подождите и повторите.", retryAfter: rlUser.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rlUser.retryAfterSec) } }
    );
  }
  const rlIp = await rateLimitConsume({
    key: `post:api/bots:ip:${ip}`,
    limit: 45,
    windowSec: 3600,
  });
  if (!rlIp.ok) {
    return NextResponse.json(
      { error: "Слишком много запросов. Подождите и повторите.", retryAfter: rlIp.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rlIp.retryAfterSec) } }
    );
  }

  const rlIpMinute = await rateLimitConsume({
    key: `post:api/bots:ip:min:${ip}`,
    limit: 25,
    windowSec: 60,
  });
  if (!rlIpMinute.ok) {
    logSecurityEvent({
      route: "POST /api/bots",
      action: "RATE_IP_MINUTE",
      userId: session.user.id,
      ip,
      userAgent: req.headers.get("user-agent"),
      severity: "warn",
      meta: { retryAfter: rlIpMinute.retryAfterSec },
    });
    return NextResponse.json(
      { error: "Слишком частые запросы с вашей сети.", retryAfter: rlIpMinute.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rlIpMinute.retryAfterSec) } }
    );
  }

  const raw = await req.text().catch(() => "");
  if (raw.length > MAX_JSON_BYTES) {
    return NextResponse.json({ error: "Слишком большой JSON" }, { status: 413 });
  }

  let body: unknown;
  try {
    body = raw ? JSON.parse(raw) : null;
  } catch {
    return NextResponse.json({ error: "Невалидный JSON" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Невалидный запрос", details: parsed.error.flatten() }, { status: 400 });
  }

  const rsk = parsed.data.risk;
  if (rsk?.pageEnteredAtMs) {
    const dwell = Date.now() - rsk.pageEnteredAtMs;
    const lowIx = typeof rsk.interactionSignals === "number" ? rsk.interactionSignals < 3 : false;
    if (dwell >= 0 && dwell < 1200 && lowIx) {
      logSecurityEvent({
        route: "POST /api/bots",
        action: "RISK_FAST_OR_LOW_SIGNALS",
        userId: session.user.id,
        ip,
        userAgent: req.headers.get("user-agent"),
        severity: "warn",
        meta: { dwellMs: dwell, interactionSignals: rsk.interactionSignals, tzOffsetMin: rsk.tzOffsetMin },
      });
    }
  }

  if (parsed.data.templateId) {
    const template = getTemplate(parsed.data.templateId);
    if (!template) {
      return NextResponse.json({ error: "Шаблон не найден" }, { status: 404 });
    }
  }

  const tsGate = await gateTurnstileForBotCreation(parsed.data.turnstileToken);
  if (!tsGate.ok) {
    logSecurityEvent({
      route: "POST /api/bots",
      action: "TURNSTILE_FAIL",
      userId: session.user.id,
      ip,
      userAgent: req.headers.get("user-agent"),
      severity: "deny",
      meta: { status: tsGate.status },
    });
    return NextResponse.json({ error: tsGate.message }, { status: tsGate.status });
  }

  const nonceOk = await tryInsertReplayNonce({
    rawNonceUuid: replayNonceParsed,
    userHint: session.user.id,
  });
  if (!nonceOk) {
    logSecurityEvent({
      route: "POST /api/bots",
      action: "NONCE_REPLAY",
      userId: session.user.id,
      ip,
      userAgent: req.headers.get("user-agent"),
      severity: "warn",
      meta: {},
    });
    return NextResponse.json(
      { error: "Повтор запроса (replay). Обновите страницу и попробуйте снова.", code: "REPLAY" },
      { status: 409 }
    );
  }

  const orgs = await db
    .select()
    .from(schema.organization)
    .where(eq(schema.organization.ownerId, session.user.id))
    .limit(1);

  let org = orgs[0];
  if (!org) {
    const inserted = await db
      .insert(schema.organization)
      .values({
        name: session.user.name ?? "Личный workspace",
        slug: `org-${session.user.id.slice(0, 8)}`,
        ownerId: session.user.id,
      })
      .returning();
    org = inserted[0]!;
  }

  const existingBots = await db
    .select()
    .from(schema.bot)
    .where(eq(schema.bot.organizationId, org.id));

  const plan = PLANS[org.plan];
  if (existingBots.length >= plan.limits.maxBots) {
    return NextResponse.json(
      {
        error: `Лимит ботов на тарифе ${plan.name} (${plan.limits.maxBots}). Перейдите на старший тариф.`,
        code: "LIMIT_REACHED",
      },
      { status: 402 }
    );
  }

  const signatureHeader = req.headers.get(SIGNATURE_HEADER);
  const mutationConsumed = await verifyHmacAndConsumeBotMutationTicket({
    plainToken: parsed.data.mutationToken,
    userId: session.user.id,
    rawBodyUtf8: raw,
    replayNonceUuid: replayNonceParsed,
    signatureHeader,
  });

  if (!mutationConsumed) {
    logSecurityEvent({
      route: "POST /api/bots",
      action: "MUTATION_OR_HMAC_REJECT",
      userId: session.user.id,
      ip,
      userAgent: req.headers.get("user-agent"),
      severity: "deny",
      meta: { hasSig: Boolean(signatureHeader?.trim()) },
    });
    return NextResponse.json(
      {
        error: "Неверная подпись запроса, истёкший билет или неверное время запроса (проверьте часы).",
        code: "REQUEST_SIGNING_INVALID",
      },
      { status: 403 }
    );
  }

  const promptTrimmed = parsed.data.prompt?.trim() ?? "";

  if (env.BOT_CREATE_USE_QUEUE && isBotCreateQueueEnabled()) {
    const ins = await db
      .insert(schema.botCreationJob)
      .values({
        userId: session.user.id,
        organizationId: org.id,
        status: "queued",
        payload: {
          prompt: promptTrimmed || undefined,
          templateId: parsed.data.templateId,
          name: parsed.data.name,
          idempotencyKey: idemHeader && idemHeader.length <= 200 ? idemHeader : null,
        },
      })
      .returning();
    const jobRow = ins[0]!;
    const enqueued = await enqueueBotCreateJob(jobRow.id);
    if (enqueued) {
      logSecurityEvent({
        route: "POST /api/bots",
        action: "BOT_CREATE_ENQUEUED",
        userId: session.user.id,
        ip,
        userAgent: req.headers.get("user-agent"),
        severity: "info",
        meta: { jobId: jobRow.id },
      });
      return NextResponse.json(
        {
          queued: true,
          jobId: jobRow.id,
          pollUrl: `/api/bots/create-jobs/${jobRow.id}`,
          message:
            "Генерация поставлена в очередь. Опрашивайте pollUrl до статуса succeeded или откройте раздел «Боты» позже.",
        },
        { status: 202 }
      );
    }
    await db.delete(schema.botCreationJob).where(eq(schema.botCreationJob.id, jobRow.id));
  }

  const result = await executeBotCreation(org, {
    userId: session.user.id,
    promptTrimmed,
    templateId: parsed.data.templateId,
    name: parsed.data.name,
  });

  if (!result.ok) {
    return NextResponse.json(
      result.code ? { error: result.error, code: result.code } : { error: result.error },
      { status: result.status }
    );
  }

  const responsePayload = result.responsePayload;

  if (idemHeader && idemHeader.length <= 200) {
    await idempotencySet(session.user.id, "POST /api/bots", idemHeader, JSON.stringify(responsePayload), 3600);
  }

  logSecurityEvent({
    route: "POST /api/bots",
    action: "BOT_CREATED_SYNC",
    userId: session.user.id,
    ip,
    userAgent: req.headers.get("user-agent"),
    severity: "info",
    meta: { botId: responsePayload.botId },
  });

  return NextResponse.json(responsePayload);
}
