import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getPayment, verifyWebhookSource } from "@/lib/billing/yookassa";
import type { Plan } from "@/lib/db/schema";
import * as Sentry from "@sentry/nextjs";
import { serviceLog } from "@/lib/service-log";

const eventSchema = z.object({
  event: z.string(),
  object: z.object({
    id: z.string(),
    status: z.string(),
    paid: z.boolean().optional(),
    metadata: z
      .object({
        orgId: z.string().optional(),
        plan: z.string().optional(),
        userId: z.string().optional(),
      })
      .optional(),
    payment_method: z
      .object({
        id: z.string(),
        saved: z.boolean(),
      })
      .optional(),
  }),
});

const PLANS_ALLOWED: Plan[] = ["free", "start", "pro", "business", "enterprise"];

export async function POST(req: Request) {
  // Базовая верификация: IP-источник + повторная проверка через API
  const headerEntries = Array.from(req.headers.entries()).reduce<Record<string, string>>(
    (acc, [k, v]) => {
      acc[k] = v;
      return acc;
    },
    {}
  );
  if (!verifyWebhookSource({ headers: headerEntries })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const { event, object } = parsed.data;

  // Двойная проверка платежа через API
  let actualPayment;
  try {
    actualPayment = await getPayment(object.id);
  } catch (err) {
    Sentry.captureException(err, { extra: { paymentId: object.id } });
    serviceLog("billing_webhook", "get_payment_failed", {
      paymentId: object.id,
      error: err instanceof Error ? err.message : String(err),
    });
    console.error("[yookassa webhook] cannot verify payment:", err);
    return NextResponse.json({ error: "Cannot verify" }, { status: 500 });
  }

  const meta = actualPayment.metadata;
  if (!meta?.orgId || !meta?.plan) {
    return NextResponse.json({ ok: true, info: "no metadata" });
  }

  const orgId = meta.orgId;
  const plan = meta.plan as Plan;
  if (!PLANS_ALLOWED.includes(plan)) {
    return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
  }

  if (event === "payment.succeeded" && actualPayment.status === "succeeded") {
    let skippedDuplicate = false;
    try {
      await db.transaction(async (tx) => {
        const inserted = await tx
          .insert(schema.billingWebhookDedup)
          .values({ paymentId: object.id })
          .onConflictDoNothing()
          .returning({ paymentId: schema.billingWebhookDedup.paymentId });

        if (!inserted.length) {
          skippedDuplicate = true;
          return;
        }

        await tx.update(schema.organization).set({ plan }).where(eq(schema.organization.id, orgId));

        const existingSub = await tx
          .select()
          .from(schema.subscription)
          .where(eq(schema.subscription.organizationId, orgId))
          .limit(1);

        const periodEnd = new Date();
        periodEnd.setMonth(periodEnd.getMonth() + 1);

        if (existingSub[0]) {
          await tx
            .update(schema.subscription)
            .set({
              plan,
              status: "active",
              yookassaPaymentMethodId: actualPayment.payment_method?.id ?? null,
              currentPeriodEnd: periodEnd,
              canceledAt: null,
              updatedAt: new Date(),
            })
            .where(eq(schema.subscription.id, existingSub[0].id));
        } else {
          await tx.insert(schema.subscription).values({
            organizationId: orgId,
            plan,
            status: "active",
            yookassaPaymentMethodId: actualPayment.payment_method?.id ?? null,
            currentPeriodEnd: periodEnd,
          });
        }
      });
    } catch (err) {
      Sentry.captureException(err, { extra: { paymentId: object.id, orgId, event } });
      serviceLog("billing_webhook", "payment_succeeded_tx_failed", {
        paymentId: object.id,
        orgId,
        error: err instanceof Error ? err.message : String(err),
      });
      return NextResponse.json({ error: "Не удалось активировать подписку" }, { status: 500 });
    }

    if (skippedDuplicate) {
      serviceLog("billing_webhook", "skipped_duplicate_payment", { paymentId: object.id, orgId });
      return NextResponse.json({ ok: true, duplicate: true });
    }
    serviceLog("billing_webhook", "payment_succeeded_processed", { paymentId: object.id, orgId, plan });
  } else if (event === "payment.canceled") {
    const sub = await db
      .select()
      .from(schema.subscription)
      .where(eq(schema.subscription.organizationId, orgId))
      .limit(1);
    if (sub[0]) {
      await db
        .update(schema.subscription)
        .set({ status: "past_due" })
        .where(eq(schema.subscription.id, sub[0].id));
    }
  }

  return NextResponse.json({ ok: true });
}
