import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "@/lib/auth/server";
import { generateBotSpec } from "@/lib/ai/generator";
import { rateLimitConsume } from "@/lib/rate-limit";
import { USER_PROMPT_MAX_CHARS } from "@/lib/bots/patch-instruction-limit";
import { env } from "@/lib/env";

const bodySchema = z.object({
  prompt: z.string().trim().min(5).max(USER_PROMPT_MAX_CHARS),
});

/**
 * Превью-генерация BotSpec без сохранения в БД.
 * Для use case'а "посмотреть, что AI сгенерит, перед сохранением".
 */
export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const rl = await rateLimitConsume({
    key: `post:api/generate:user:${session.user.id}`,
    limit: 40,
    windowSec: 3600,
  });
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Слишком много запросов", retryAfter: rl.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success)
    return NextResponse.json({ error: "Невалидный запрос", details: parsed.error.flatten() }, { status: 400 });

  try {
    const result = await generateBotSpec(parsed.data.prompt);
    return NextResponse.json({
      spec: result.spec,
      usage: result.usage,
      modelUsed: result.modelUsed,
      durationMs: result.durationMs,
    });
  } catch (err) {
    console.error("[POST /api/generate] failed:", err);
    const expose = env.NODE_ENV === "development";
    return NextResponse.json(
      {
        error: "Не удалось сгенерировать",
        ...(expose ? { details: err instanceof Error ? err.message : String(err) } : {}),
      },
      { status: 500 }
    );
  }
}
