import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getServerSession } from "@/lib/auth/server";
import { tailLogs } from "@/lib/sandbox/orchestrator";
import { sanitizePgText } from "@/lib/sanitize-pg-text";
import { clientIpFromRequest, rateLimitConsume } from "@/lib/rate-limit";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const { id: botId } = await params;
  const ip = clientIpFromRequest(req);

  const rlUser = await rateLimitConsume({
    key: `get:api/bots/runtime-logs:user:${session.user.id}:${botId}`,
    limit: 45,
    windowSec: 60,
  });
  if (!rlUser.ok) {
    return NextResponse.json(
      { error: "Слишком часто" },
      { status: 429, headers: { "Retry-After": String(rlUser.retryAfterSec) } }
    );
  }

  const rlIp = await rateLimitConsume({
    key: `get:api/bots/runtime-logs:ip:${ip}`,
    limit: 120,
    windowSec: 60,
  });
  if (!rlIp.ok) {
    return NextResponse.json(
      { error: "Слишком часто" },
      { status: 429, headers: { "Retry-After": String(rlIp.retryAfterSec) } }
    );
  }

  const orgs = await db
    .select()
    .from(schema.organization)
    .where(eq(schema.organization.ownerId, session.user.id))
    .limit(1);
  const org = orgs[0];
  if (!org) return NextResponse.json({ error: "Не найдено" }, { status: 404 });

  const bots = await db
    .select()
    .from(schema.bot)
    .where(and(eq(schema.bot.id, botId), eq(schema.bot.organizationId, org.id)))
    .limit(1);
  if (!bots[0]) return NextResponse.json({ error: "Бот не найден" }, { status: 404 });

  const deps = await db
    .select()
    .from(schema.deployment)
    .where(eq(schema.deployment.botId, botId))
    .orderBy(desc(schema.deployment.createdAt))
    .limit(1);
  const dep = deps[0];
  if (!dep?.containerId) {
    return NextResponse.json({ logs: "Нет активного контейнера. Нажмите «Запустить»." });
  }

  const raw = await tailLogs(dep.containerId, 500);
  return NextResponse.json({ logs: sanitizePgText(raw, 24_000) });
}
