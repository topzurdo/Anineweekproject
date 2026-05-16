import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getServerSession } from "@/lib/auth/server";
import { PLANS } from "@/lib/billing/plans";
import { createPayment } from "@/lib/billing/yookassa";
import { env } from "@/lib/env";
import { clientIpFromRequest, rateLimitConsume } from "@/lib/rate-limit";
import { serviceLog } from "@/lib/service-log";

const planSchema = z.enum(["free", "start", "pro", "business"]);

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  const formData = await req.formData();
  const planValue = formData.get("plan");
  const parsed = planSchema.safeParse(planValue);
  if (!parsed.success) return NextResponse.json({ error: "Неверный план" }, { status: 400 });
  const plan = parsed.data;

  const orgs = await db
    .select()
    .from(schema.organization)
    .where(eq(schema.organization.ownerId, session.user.id))
    .limit(1);
  const org = orgs[0];
  if (!org) return NextResponse.json({ error: "Organization не найдена" }, { status: 404 });

  const rlUser = await rateLimitConsume({
    key: `post:billing:checkout:user:${session.user.id}`,
    limit: 40,
    windowSec: 3600,
  });
  if (!rlUser.ok) {
    return NextResponse.json(
      { error: "Слишком много запросов оформления оплаты.", retryAfter: rlUser.retryAfterSec },
      {
        status: 429,
        headers: { "Retry-After": String(rlUser.retryAfterSec) },
      }
    );
  }
  const ip = clientIpFromRequest(req);
  const rlIp = await rateLimitConsume({
    key: `post:billing:checkout:ip:${ip}`,
    limit: 80,
    windowSec: 3600,
  });
  if (!rlIp.ok) {
    return NextResponse.json(
      { error: "Слишком много запросов с вашей сети.", retryAfter: rlIp.retryAfterSec },
      {
        status: 429,
        headers: { "Retry-After": String(rlIp.retryAfterSec) },
      }
    );
  }

  // Free план — просто переключаем
  if (plan === "free") {
    await db.update(schema.organization).set({ plan }).where(eq(schema.organization.id, org.id));
    return NextResponse.redirect(new URL("/settings/billing?downgraded=1", req.url));
  }

  const config = PLANS[plan];

  // В dev/без ЮKassa — просто переключаем тариф без оплаты (для разработки)
  if (!env.YOOKASSA_SHOP_ID || !env.YOOKASSA_SECRET_KEY) {
    await db.update(schema.organization).set({ plan }).where(eq(schema.organization.id, org.id));
    return NextResponse.redirect(
      new URL("/settings/billing?dev=1&plan=" + plan, req.url)
    );
  }

  try {
    const payment = await createPayment({
      amountRub: config.priceRub,
      description: `Подписка BotForge ${config.name}`,
      returnUrl: `${env.NEXT_PUBLIC_APP_URL}/settings/billing?success=1`,
      customerEmail: session.user.email ?? undefined,
      savePaymentMethod: true,
      metadata: {
        orgId: org.id,
        plan,
        userId: session.user.id,
      },
    });

    return NextResponse.redirect(payment.confirmation?.confirmation_url ?? `${env.NEXT_PUBLIC_APP_URL}/settings/billing`);
  } catch (err) {
    serviceLog("checkout", "create_payment_failed", {
      plan,
      orgId: org.id,
      error: err instanceof Error ? err.message : String(err),
    });
    console.error("[checkout] failed:", err);
    return NextResponse.redirect(new URL("/settings/billing?error=1", req.url));
  }
}
