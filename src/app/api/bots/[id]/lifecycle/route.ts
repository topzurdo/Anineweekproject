import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getServerSession } from "@/lib/auth/server";
import { encryptBotToken, decryptBotToken, looksLikeTelegramBotToken } from "@/lib/bot-token-crypto";
import {
  persistGeneratedDeploy,
  stopGeneratedBotDeployments,
} from "@/lib/bots/generated-bot-deploy-service";
import { GeneratedBotProjectSchema } from "@/lib/schemas/generated-bot-project";
import { clientIpFromRequest, rateLimitConsume } from "@/lib/rate-limit";

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    token: z.string().min(20).max(200),
  }),
  z.object({ action: z.literal("stop") }),
  z.object({
    action: z.literal("restart"),
    token: z.string().max(200).optional(),
  }),
  z.object({
    action: z.literal("update_token"),
    token: z.string().min(20).max(200),
  }),
]);

async function findOrgBot(userId: string, botId: string) {
  const orgs = await db
    .select()
    .from(schema.organization)
    .where(eq(schema.organization.ownerId, userId))
    .limit(1);
  const org = orgs[0];
  if (!org) return null;
  const bots = await db
    .select()
    .from(schema.bot)
    .where(and(eq(schema.bot.id, botId), eq(schema.bot.organizationId, org.id)))
    .limit(1);
  const bot = bots[0];
  if (!bot) return null;
  return { org, bot };
}

function parseGeneratedProject(bot: (typeof schema.bot.$inferSelect) | undefined) {
  if (!bot) return null;
  return GeneratedBotProjectSchema.safeParse(bot.generatedProject);
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const { id: botId } = await params;
  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Невалидный запрос", details: parsed.error.flatten() }, { status: 400 });
  }

  const found = await findOrgBot(session.user.id, botId);
  if (!found) return NextResponse.json({ error: "Бот не найден" }, { status: 404 });
  const { bot } = found;

  const rl = await rateLimitConsume({
    key: `post:api/bots:lifecycle:user:${session.user.id}`,
    limit: 80,
    windowSec: 3600,
  });
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Слишком много запросов управления ботом", retryAfter: rl.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }
  const ip = clientIpFromRequest(req);
  const rlIp = await rateLimitConsume({
    key: `post:api/bots:lifecycle:ip:${ip}`,
    limit: 150,
    windowSec: 3600,
  });
  if (!rlIp.ok) {
    return NextResponse.json(
      { error: "Слишком много запросов", retryAfter: rlIp.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rlIp.retryAfterSec) } }
    );
  }

  const applyStopSideEffects = async () => {
    await stopGeneratedBotDeployments(botId);
  };

  try {
    if (parsed.data.action === "update_token") {
      const token = parsed.data.token.trim();
      if (!looksLikeTelegramBotToken(token)) {
        return NextResponse.json({ error: "Похоже на неверный формат токена Telegram (@BotFather)" }, { status: 400 });
      }
      const enc = encryptBotToken(token);
      await db
        .update(schema.bot)
        .set({ encryptedToken: enc, updatedAt: new Date() })
        .where(eq(schema.bot.id, botId));

      if (bot.status !== "running") {
        return NextResponse.json({ ok: true, mode: "token_saved" });
      }

      const projectForRedeploy = parseGeneratedProject(bot);
      if (!projectForRedeploy?.success) {
        return NextResponse.json({
          ok: true,
          mode: "token_saved",
          redeploySkipped: true,
          message:
            "Токен сохранён. Автоматически перезапустить контейнер нельзя — проект некорректен. После правок нажмите «Перезапуск».",
        });
      }

      await applyStopSideEffects();
      const deployAfterToken = await persistGeneratedDeploy(botId, token, projectForRedeploy.data);

      if (deployAfterToken.status !== "running") {
        return NextResponse.json(
          {
            ok: false,
            error: "Токен сохранён, но не удалось перезапустить Docker с новым токеном.",
            deployLog: deployAfterToken.logTail,
          },
          { status: 502 }
        );
      }
      return NextResponse.json({ ok: true, mode: "token_updated_redeployed" });
    }

    if (parsed.data.action === "stop") {
      await applyStopSideEffects();
      await db
        .update(schema.bot)
        .set({ status: "stopped", updatedAt: new Date() })
        .where(eq(schema.bot.id, botId));
      return NextResponse.json({ ok: true, mode: "stopped" });
    }

    const projectParsed = parseGeneratedProject(bot);
    if (!projectParsed?.success) {
      return NextResponse.json(
        {
          error:
            "Нет валидного сгенерированного Python-проекта. Создайте бота по описанию (prompt) или откройте вкладку «Код».",
        },
        { status: 400 }
      );
    }
    const project = projectParsed.data;

    if (parsed.data.action === "start") {
      const token = parsed.data.token.trim();
      if (!looksLikeTelegramBotToken(token)) {
        return NextResponse.json({ error: "Похоже на неверный формат токена Telegram (@BotFather)" }, { status: 400 });
      }
      await applyStopSideEffects();

      const deploy = await persistGeneratedDeploy(botId, token, project);

      if (deploy.status !== "running") {
        return NextResponse.json(
          {
            ok: false,
            error: "Не удалось запустить бота в Docker. Проверьте, что Docker запущен и образ доступен.",
            deployLog: deploy.logTail,
          },
          { status: 502 }
        );
      }
      return NextResponse.json({ ok: true, mode: "started" });
    }

    // restart
    let tokenPlain: string | undefined = parsed.data.token?.trim();
    if (!tokenPlain) {
      if (!bot.encryptedToken) {
        return NextResponse.json({ error: "Токен не сохранён — укажите токен при перезапуске" }, { status: 400 });
      }
      try {
        tokenPlain = decryptBotToken(bot.encryptedToken);
      } catch {
        return NextResponse.json({ error: "Не удалось прочитать сохранённый токен — введите заново" }, { status: 400 });
      }
    } else if (!looksLikeTelegramBotToken(tokenPlain)) {
      return NextResponse.json({ error: "Похоже на неверный формат токена Telegram (@BotFather)" }, { status: 400 });
    }

    await applyStopSideEffects();

    const deploy = await persistGeneratedDeploy(botId, tokenPlain!, project);

    if (deploy.status !== "running") {
      return NextResponse.json(
        {
          ok: false,
          error: "Не удалось перезапустить бота в Docker.",
          deployLog: deploy.logTail,
        },
        { status: 502 }
      );
    }
    return NextResponse.json({ ok: true, mode: "restarted" });
  } catch (err) {
    console.error("[bot lifecycle]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Ошибка жизненного цикла" },
      { status: 500 }
    );
  }
}
