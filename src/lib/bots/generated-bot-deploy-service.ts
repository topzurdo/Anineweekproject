import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { decryptBotToken, encryptBotToken } from "@/lib/bot-token-crypto";
import {
  deployGeneratedBotContainer,
  removeBot,
  removeBotContainerByName,
  stopBot,
} from "@/lib/sandbox/orchestrator";
import {
  GeneratedBotProjectSchema,
  type GeneratedBotProject,
} from "@/lib/schemas/generated-bot-project";
import { env } from "@/lib/env";
import { serviceLog } from "@/lib/service-log";

export function sandboxGeminiSecretEnv(): Record<string, string> | undefined {
  const k = env.geminiApiKey?.trim();
  return k ? { BOTFORGE_GEMINI_API_KEY: k } : undefined;
}

export async function getLatestDeployment(botId: string) {
  const rows = await db
    .select()
    .from(schema.deployment)
    .where(eq(schema.deployment.botId, botId))
    .orderBy(desc(schema.deployment.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

/** Остановить контейнер по имени и последнюю запись deployment (если есть). */
export async function stopGeneratedBotDeployments(botId: string): Promise<void> {
  await removeBotContainerByName(botId);
  const dep = await getLatestDeployment(botId);
  if (dep?.containerId) {
    await stopBot(dep.containerId);
    await removeBot(dep.containerId);
  }
}

export async function persistGeneratedDeploy(botId: string, tokenPlain: string, project: GeneratedBotProject) {
  const enc = encryptBotToken(tokenPlain);
  const deploy = await deployGeneratedBotContainer({
    botId,
    telegramToken: tokenPlain,
    files: project.files,
    entrypoint: project.entrypoint,
    runtimeEnv: sandboxGeminiSecretEnv(),
  });

  const versionRows = await db
    .select({ v: schema.deployment.version })
    .from(schema.deployment)
    .where(eq(schema.deployment.botId, botId))
    .orderBy(desc(schema.deployment.version))
    .limit(1);
  const nextVersion = (versionRows[0]?.v ?? 0) + 1;

  const [dep] = await db
    .insert(schema.deployment)
    .values({
      botId,
      version: nextVersion,
      status: deploy.status === "running" ? "live" : "failed",
      containerId: deploy.containerId || null,
      webhookUrl: null,
      deployedAt: deploy.status === "running" ? new Date() : null,
      errorMessage: deploy.status === "failed" ? (deploy.logTail ?? "deploy_failed").slice(0, 4000) : null,
    })
    .returning();

  await db
    .update(schema.bot)
    .set({
      encryptedToken: enc,
      status: deploy.status === "running" ? "running" : "failed",
      currentDeploymentId: dep?.id ?? null,
      updatedAt: new Date(),
    })
    .where(eq(schema.bot.id, botId));

  if (deploy.status !== "running") {
    serviceLog("bot_deploy", "container_failed", {
      botId,
      logTailPreview: deploy.logTail?.slice(0, 800),
    });
  }

  return deploy;
}

export type RedeployAfterPatchResult =
  | { skipped: true }
  | { ok: true }
  | { ok: false; error: string; deployLog?: string };

/**
 * После PATCH кода в БД: если бот был в статусе «работает», поднимаем новый контейнер с тем же токеном.
 */
export async function redeployGeneratedBotAfterCodegenPatch(botId: string): Promise<RedeployAfterPatchResult> {
  const bots = await db.select().from(schema.bot).where(eq(schema.bot.id, botId)).limit(1);
  const bot = bots[0];
  if (!bot || bot.status !== "running") return { skipped: true };

  const projectParsed = GeneratedBotProjectSchema.safeParse(bot.generatedProject);
  if (!projectParsed.success) {
    serviceLog("bot_deploy", "redeploy_patch_invalid_schema", { botId });
    return {
      ok: false,
      error: "Проект в БД после правки не проходит схему — автоперезапуск отменён.",
    };
  }

  let tokenPlain: string;
  try {
    if (!bot.encryptedToken) {
      serviceLog("bot_deploy", "redeploy_missing_token", { botId });
      return {
        ok: false,
        error: "Нет сохранённого токена Telegram — сохраните токен и нажмите «Запуск».",
      };
    }
    tokenPlain = decryptBotToken(bot.encryptedToken);
  } catch {
    serviceLog("bot_deploy", "redeploy_decrypt_failed", { botId });
    return { ok: false, error: "Не удалось расшифровать токен для автоперезапуска." };
  }

  await stopGeneratedBotDeployments(botId);

  const deploy = await persistGeneratedDeploy(botId, tokenPlain, projectParsed.data);

  if (deploy.status !== "running") {
    serviceLog("bot_deploy", "redeploy_container_failed", { botId });
    return {
      ok: false,
      error: "Не удалось поднять контейнер с новым кодом.",
      deployLog: deploy.logTail,
    };
  }

  serviceLog("bot_deploy", "redeploy_patch_ok", { botId });
  return { ok: true };
}
