import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/server";
import { clientIpFromRequest, rateLimitConsume } from "@/lib/rate-limit";
import { mintBotMutationTicket } from "@/lib/security/bot-mutation-db";
import { assertTrustedBrowserMutation, BOTFORGE_WEB_CLIENT_MARKER } from "@/lib/security/trusted-browser";

const MINT_RL_USER_HOUR = { limit: 40, windowSec: 3600 };
const MINT_RL_IP_HOUR = { limit: 120, windowSec: 3600 };
const MINT_BURST_USER = { limit: 12, windowSec: 120 };

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  }

  const probe = assertTrustedBrowserMutation(req);
  if (probe) {
    return NextResponse.json({ error: probe.message }, { status: probe.status });
  }

  const ip = clientIpFromRequest(req);

  const burst = await rateLimitConsume({
    key: `mint:bot:user:burst:${session.user.id}`,
    limit: MINT_BURST_USER.limit,
    windowSec: MINT_BURST_USER.windowSec,
  });
  if (!burst.ok) {
    return NextResponse.json(
      { error: "Слишком частые запросы билетов создания.", retryAfter: burst.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(burst.retryAfterSec) } }
    );
  }

  const rlUser = await rateLimitConsume({
    key: `mint:bot:user:${session.user.id}`,
    limit: MINT_RL_USER_HOUR.limit,
    windowSec: MINT_RL_USER_HOUR.windowSec,
  });
  if (!rlUser.ok) {
    return NextResponse.json(
      { error: "Лимит запросов билетов. Подождите.", retryAfter: rlUser.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rlUser.retryAfterSec) } }
    );
  }

  const rlIp = await rateLimitConsume({
    key: `mint:bot:ip:${ip}`,
    limit: MINT_RL_IP_HOUR.limit,
    windowSec: MINT_RL_IP_HOUR.windowSec,
  });
  if (!rlIp.ok) {
    return NextResponse.json(
      { error: "Слишком много запросов с этой сети.", retryAfter: rlIp.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rlIp.retryAfterSec) } }
    );
  }

  const ua = req.headers.get("user-agent") ?? "";
  const { plainToken, signingKey, expiresAt } = await mintBotMutationTicket({
    userId: session.user.id,
    ip,
    userAgent: ua,
  });

  return NextResponse.json({
    mutationToken: plainToken,
    signingKey,
    userId: session.user.id,
    expiresAt: expiresAt.toISOString(),
    /** Подсказка фронту — тот же маркер, что и у POST /api/bots */
    clientHeader: BOTFORGE_WEB_CLIENT_MARKER,
  });
}
