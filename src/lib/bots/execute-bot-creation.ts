import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { runBotCodegenAgent } from "@/lib/ai/codegen-agent";
import { getTemplate } from "@/lib/templates";
import { PLANS } from "@/lib/billing/plans";
import { botSpecToGeneratedProject } from "@/lib/code-gen/spec-to-project";
import { sanitizePgText } from "@/lib/sanitize-pg-text";
import { pipelineLog } from "@/lib/pipeline-logger";

export type BotCreationOrg = typeof schema.organization.$inferSelect;

export type ExecuteBotCreationInput = {
  userId: string;
  promptTrimmed: string;
  templateId?: string;
  name?: string;
};

export type BotCreationOk = {
  ok: true;
  responsePayload: {
    botId: string;
    name: string;
    status: string;
    summary?: unknown;
    verifyLogged: boolean;
  };
};

export type BotCreationErr = {
  ok: false;
  status: number;
  error: string;
  code?: string;
};

/** Тяжёлая генерация после всех антиабьюз проверок (синхронно или из BullMQ worker). */
export async function executeBotCreation(
  org: BotCreationOrg,
  input: ExecuteBotCreationInput
): Promise<BotCreationOk | BotCreationErr> {
  const existingBots = await db
    .select()
    .from(schema.bot)
    .where(eq(schema.bot.organizationId, org.id));

  const plan = PLANS[org.plan];
  if (existingBots.length >= plan.limits.maxBots) {
    return {
      ok: false,
      status: 402,
      error: `Лимит ботов на тарифе ${plan.name} (${plan.limits.maxBots}). Перейдите на старший тариф.`,
      code: "LIMIT_REACHED",
    };
  }

  const { templateId, name, userId, promptTrimmed } = input;

  try {
    let spec: unknown = null;
    let generatedProject: unknown;
    let botName = name ?? "Новый бот";
    let promptSummary = promptTrimmed;
    let geminiLastInteractionId: string | null = null;
    let codegenAgentLog: string | null = null;
    let codegenVerifyLog: string | null = null;
    let generationDurationMs: number | undefined;

    if (templateId) {
      const template = getTemplate(templateId);
      if (!template) {
        return { ok: false, status: 404, error: "Шаблон не найден", code: "TEMPLATE_NOT_FOUND" };
      }
      spec = template.spec;
      generatedProject = botSpecToGeneratedProject(template.spec, randomUUID());
      botName = template.name;
      promptSummary = `Шаблон: ${template.name}`;
      await db.insert(schema.generationJob).values({
        userId,
        prompt: promptSummary,
        status: "succeeded",
        modelUsed: "template+deterministic",
        resultSpec: template.spec,
        resultProject: generatedProject,
        agentStepSummary: "legacy: BotSpec → code-gen",
      });
    } else if (promptTrimmed) {
      const result = await runBotCodegenAgent(promptTrimmed);
      generatedProject = result.project;
      botName = result.project.name;
      promptSummary = promptTrimmed;
      geminiLastInteractionId = result.lastInteractionId;
      codegenAgentLog = result.agentStepSummary;
      codegenVerifyLog = result.verifyLog;
      generationDurationMs = result.durationMs;

      await db.insert(schema.generationJob).values({
        userId,
        prompt: promptTrimmed,
        status: "succeeded",
        inputTokens: result.usage?.promptTokens,
        outputTokens: result.usage?.candidatesTokens,
        modelUsed: "gemini-interactions",
        durationMs: result.durationMs,
        resultProject: result.project,
        agentStepSummary: sanitizePgText(
          `${result.agentStepSummary}\n\n[verify x${result.verifyAttempts}]\n${result.verifyLog.slice(0, 8000)}`
        ),
      });
    } else {
      return { ok: false, status: 400, error: "Нужен либо prompt, либо templateId" };
    }

    const [bot] = await db
      .insert(schema.bot)
      .values({
        organizationId: org.id,
        createdBy: userId,
        name: botName,
        description:
          typeof (generatedProject as { description?: string })?.description === "string"
            ? (generatedProject as { description: string }).description
            : null,
        channel: "telegram",
        status: "draft",
        spec,
        generatedProject,
        geminiLastInteractionId,
        codegenAgentLog,
        codegenVerifyLog,
        promptSummary,
      })
      .returning();

    pipelineLog("api.bots", "bot row inserted", {
      botId: bot!.id,
      mode: templateId ? "template" : "prompt-codegen",
      generationMs: generationDurationMs,
    });

    return {
      ok: true,
      responsePayload: {
        botId: bot!.id,
        name: bot!.name,
        status: bot!.status,
        summary: (generatedProject as { summary?: string })?.summary,
        verifyLogged: Boolean(codegenVerifyLog),
      },
    };
  } catch (err) {
    console.error("[executeBotCreation] failed:", err);

    if (promptTrimmed) {
      await db.insert(schema.generationJob).values({
        userId,
        prompt: promptTrimmed,
        status: "failed",
        errorMessage: sanitizePgText(err instanceof Error ? err.message : String(err)),
      });
    }

    return {
      ok: false,
      status: 500,
      error: "Не удалось сгенерировать бота. Попробуйте ещё раз или переформулируйте описание.",
      code: "GENERATION_FAILED",
    };
  }
}
