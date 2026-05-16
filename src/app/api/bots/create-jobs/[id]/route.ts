import { eq, and } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/lib/db";
import { getServerSession } from "@/lib/auth/server";
import { clientIpFromRequest, rateLimitConsume } from "@/lib/rate-limit";

/** Статус фонового создания бота (poll после 202 из POST /api/bots). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession();
  if (!session) return NextResponse.json({ error: "Не авторизован" }, { status: 401 });

  const { id } = await params;
  const ip = clientIpFromRequest(req);

  const rlUser = await rateLimitConsume({
    key: `get:api/bots/create-jobs:user:${session.user.id}:${id}`,
    limit: 120,
    windowSec: 60,
  });
  if (!rlUser.ok) {
    return NextResponse.json(
      { error: "Слишком часто" },
      { status: 429, headers: { "Retry-After": String(rlUser.retryAfterSec) } }
    );
  }

  const rlIp = await rateLimitConsume({
    key: `get:api/bots/create-jobs:ip:${ip}`,
    limit: 300,
    windowSec: 60,
  });
  if (!rlIp.ok) {
    return NextResponse.json(
      { error: "Слишком часто" },
      { status: 429, headers: { "Retry-After": String(rlIp.retryAfterSec) } }
    );
  }

  const rows = await db
    .select()
    .from(schema.botCreationJob)
    .where(and(eq(schema.botCreationJob.id, id), eq(schema.botCreationJob.userId, session.user.id)))
    .limit(1);

  const job = rows[0];
  if (!job) return NextResponse.json({ error: "Задача не найдена" }, { status: 404 });

  return NextResponse.json({
    status: job.status,
    result: job.result,
    errorMessage: job.errorMessage,
    updatedAt: job.updatedAt.toISOString(),
  });
}
