import { stepsToTimeline } from "@/lib/ai/agent-timeline";
import { patchGeneratedBotProject, type CodegenAgentResult } from "@/lib/ai/codegen-agent";
import { summarizeInteractionSteps } from "@/lib/ai/gemini-interactions";
import { patchBotSpec } from "@/lib/ai/generator";
import { getServerSession } from "@/lib/auth/server";
import { botSpecToGeneratedProject } from "@/lib/code-gen/spec-to-project";
import { db, schema } from "@/lib/db";
import type { BotSpec } from "@/lib/schemas/bot-spec";
import { GeneratedBotProjectSchema } from "@/lib/schemas/generated-bot-project";
import { diffBotProjectFiles } from "@/lib/text/project-diff";
import {
  redeployGeneratedBotAfterCodegenPatch,
  type RedeployAfterPatchResult,
} from "@/lib/bots/generated-bot-deploy-service";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { MAX_BOT_PATCH_INSTRUCTION_CHARS } from "@/lib/bots/patch-instruction-limit";
import { clientIpFromRequest, rateLimitConsume } from "@/lib/rate-limit";
import { serviceLog } from "@/lib/service-log";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";

function redeployPayload(r: RedeployAfterPatchResult) {
  if ("skipped" in r && r.skipped) return { status: "skipped" as const };
  const ran = r as { ok: true } | { ok: false; error: string; deployLog?: string };
  if (ran.ok === true) return { status: "ok" as const };
  return { status: "error" as const, error: ran.error, deployLog: ran.deployLog };
}

const bodySchema = z.object({
  instruction: z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().min(3).max(MAX_BOT_PATCH_INSTRUCTION_CHARS)),
});

async function persistCodegenPatchResult(
  botId: string,
  userId: string,
  prompt: string,
  result: CodegenAgentResult
) {
  await db
    .update(schema.bot)
    .set({
      name: result.project.name,
      description: result.project.description,
      generatedProject: result.project,
      geminiLastInteractionId: result.lastInteractionId,
      codegenAgentLog: result.agentStepSummary,
      codegenVerifyLog: result.verifyLog,
      updatedAt: new Date(),
    })
    .where(eq(schema.bot.id, botId));

  await db.insert(schema.generationJob).values({
    botId,
    userId,
    prompt,
    status: "succeeded",
    inputTokens: result.usage?.promptTokens,
    outputTokens: result.usage?.candidatesTokens,
    modelUsed: "gemini-interactions-patch",
    durationMs: result.durationMs,
    resultProject: result.project,
    agentStepSummary: `${result.agentStepSummary}\n\n[verify x${result.verifyAttempts}]\n${result.verifyLog.slice(0, 6000)}`,
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const { id } = await params;
  const url = new URL(req.url);
  const streamNdjson = url.searchParams.get("stream") === "1";

  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Невалидный запрос", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const orgs = await db
    .select()
    .from(schema.organization)
    .where(eq(schema.organization.ownerId, session.user.id))
    .limit(1);
  const org = orgs[0];
  if (!org) return NextResponse.json({ error: "Organization не найдена" }, { status: 404 });

  const bots = await db
    .select()
    .from(schema.bot)
    .where(and(eq(schema.bot.id, id), eq(schema.bot.organizationId, org.id)))
    .limit(1);
  const bot = bots[0];
  if (!bot) return NextResponse.json({ error: "Бот не найден" }, { status: 404 });

  const rlUser = await rateLimitConsume({
    key: `patch:api/bots:user:${session.user.id}`,
    limit: 60,
    windowSec: 3600,
  });
  if (!rlUser.ok) {
    return NextResponse.json(
      {
        error: "Слишком много правок подряд",
        retryAfter: rlUser.retryAfterSec,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rlUser.retryAfterSec) },
      }
    );
  }

  const ipAddr = clientIpFromRequest(req);
  const rlIp = await rateLimitConsume({
    key: `patch:api/bots:ip:${ipAddr}`,
    limit: 180,
    windowSec: 3600,
  });
  if (!rlIp.ok) {
    return NextResponse.json(
      {
        error: "Слишком много запросов с вашей сети",
        retryAfter: rlIp.retryAfterSec,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rlIp.retryAfterSec) },
      }
    );
  }

  try {
    const projParsed = GeneratedBotProjectSchema.safeParse(bot.generatedProject);

    if (projParsed.success) {
      const beforeFiles = projParsed.data.files;

      if (streamNdjson) {
        const encoder = new TextEncoder();
        const readable = new ReadableStream<Uint8Array>({
          async start(controller) {
            const line = (o: Record<string, unknown>) => {
              controller.enqueue(encoder.encode(`${JSON.stringify(o)}\n`));
            };
            try {
              line({ type: "phase", phase: "gemini_start" });

              const result = await patchGeneratedBotProject({
                project: projParsed.data,
                instruction: parsed.data.instruction,
                previousInteractionId: bot.geminiLastInteractionId,
                onInteractionPoll: (ix) => {
                  const raw = summarizeInteractionSteps(ix.steps as unknown[] | undefined);
                  line({
                    type: "gemini_progress",
                    status: ix.status,
                    stepsPreview: raw
                      ? raw.split("\n").filter(Boolean).slice(-30)
                      : ([] as string[]),
                  });
                },
              });

              line({ type: "phase", phase: "persist" });
              await persistCodegenPatchResult(id, session.user.id, parsed.data.instruction, result);

              line({ type: "phase", phase: "redeploy" });
              const redeploy = redeployPayload(await redeployGeneratedBotAfterCodegenPatch(id));

              line({ type: "phase", phase: "diff" });
              const fileDiffs = diffBotProjectFiles(beforeFiles, result.project.files);
              const timeline = stepsToTimeline(result.geminiInteractionSteps);

              line({
                type: "done",
                ok: true,
                mode: "generated_project",
                filesCount: result.project.files.length,
                summary: result.project.summary ?? null,
                timeline,
                verifyLogExcerpt: result.verifyLog.slice(0, 12_000),
                verifyAttempts: result.verifyAttempts,
                agentStepSummary: result.agentStepSummary,
                fileDiffs,
                usage: result.usage ?? null,
                durationMs: result.durationMs,
                redeploy,
              });
            } catch (err) {
              Sentry.captureException(err, { tags: { route: "patch_stream", botId: id } });
              serviceLog("bot_patch", "stream_failed", {
                botId: id,
                error: err instanceof Error ? err.message : String(err),
              });
              console.error("[bot patch stream]", err);
              line({
                type: "error",
                message: err instanceof Error ? err.message : "Не удалось применить правку",
              });
            } finally {
              controller.close();
            }
          },
        });

        return new Response(readable, {
          headers: {
            "Content-Type": "application/x-ndjson; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      }

      const result = await patchGeneratedBotProject({
        project: projParsed.data,
        instruction: parsed.data.instruction,
        previousInteractionId: bot.geminiLastInteractionId,
      });

      await persistCodegenPatchResult(id, session.user.id, parsed.data.instruction, result);

      const redeploy = redeployPayload(await redeployGeneratedBotAfterCodegenPatch(id));

      const fileDiffs = diffBotProjectFiles(beforeFiles, result.project.files);
      const timeline = stepsToTimeline(result.geminiInteractionSteps);

      return NextResponse.json({
        ok: true,
        mode: "generated_project",
        filesCount: result.project.files.length,
        summary: result.project.summary,
        timeline,
        verifyLogExcerpt: result.verifyLog.slice(0, 12_000),
        verifyAttempts: result.verifyAttempts,
        agentStepSummary: result.agentStepSummary,
        fileDiffs,
        usage: result.usage ?? undefined,
        durationMs: result.durationMs,
        redeploy,
      });
    }

    if (streamNdjson) {
      return NextResponse.json(
        { error: "Потоковый режим доступен только для ботов со сгенерированным Python-проектом" },
        { status: 400 }
      );
    }

    if (!bot.spec) {
      return NextResponse.json({ error: "Нет ни BotSpec, ни сгенерированного проекта" }, { status: 400 });
    }

    const result = await patchBotSpec(bot.spec as BotSpec, parsed.data.instruction);
    const generatedProject = botSpecToGeneratedProject(result.spec, id);

    await db
      .update(schema.bot)
      .set({
        spec: result.spec,
        generatedProject,
        description: result.spec.description,
        name: result.spec.name,
        updatedAt: new Date(),
      })
      .where(eq(schema.bot.id, id));

    await db.insert(schema.generationJob).values({
      botId: id,
      userId: session.user.id,
      prompt: parsed.data.instruction,
      status: "succeeded",
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      modelUsed: result.modelUsed,
      durationMs: result.durationMs,
      resultSpec: result.spec,
      resultProject: generatedProject,
      agentStepSummary: "legacy: patchBotSpec → code-gen",
    });

    const redeploy = redeployPayload(await redeployGeneratedBotAfterCodegenPatch(id));

    return NextResponse.json({
      ok: true,
      mode: "legacy_spec",
      scenesCount: result.spec.scenes.length,
      handlersCount: result.spec.scenes.reduce((s, sc) => s + sc.handlers.length, 0),
      timeline: [] as unknown[],
      fileDiffs: [] as unknown[],
      redeploy,
    });
  } catch (err) {
    Sentry.captureException(err, { tags: { route: "patch", botId: id } });
    serviceLog("bot_patch", "patch_failed", {
      botId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    console.error("[bot patch] failed:", err);
    return NextResponse.json(
      { error: "Не удалось применить правку", details: err instanceof Error ? err.message : undefined },
      { status: 500 }
    );
  }
}
