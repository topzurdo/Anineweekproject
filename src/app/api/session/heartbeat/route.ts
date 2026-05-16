import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/server";
import { clientIpFromRequest, rateLimitConsume } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Лёгкая проверка сессии для фонового ping с клиента (без тяжёлых страниц). */
export async function GET(req: Request) {
  const ip = clientIpFromRequest(req);
  const rlIp = await rateLimitConsume({
    key: `get:api/session/heartbeat:ip:${ip}`,
    limit: 180,
    windowSec: 60,
  });
  if (!rlIp.ok) {
    return NextResponse.json(
      { error: "Слишком часто" },
      { status: 429, headers: { "Retry-After": String(rlIp.retryAfterSec) } }
    );
  }

  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const rlUser = await rateLimitConsume({
    key: `get:api/session/heartbeat:user:${session.user.id}`,
    limit: 360,
    windowSec: 60,
  });
  if (!rlUser.ok) {
    return NextResponse.json(
      { error: "Слишком часто" },
      { status: 429, headers: { "Retry-After": String(rlUser.retryAfterSec) } }
    );
  }

  return NextResponse.json({ ok: true, userId: session.user.id });
}
