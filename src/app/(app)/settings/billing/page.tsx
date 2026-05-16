import { eq } from "drizzle-orm";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { db, schema } from "@/lib/db";
import { requireSession } from "@/lib/auth/server";
import { PLANS, PLAN_ORDER } from "@/lib/billing/plans";
import { formatRub, cn } from "@/lib/utils";
import { Check, Star } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const session = await requireSession();
  const orgs = await db
    .select()
    .from(schema.organization)
    .where(eq(schema.organization.ownerId, session.user.id))
    .limit(1);
  const org = orgs[0];
  const currentPlan = org?.plan ?? "free";
  const plans = PLAN_ORDER.filter((p) => p !== "enterprise").map((id) => PLANS[id]);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Биллинг</h1>
        <p className="text-sm text-muted-foreground">Тарифы, оплата, история транзакций</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Текущий тариф</CardTitle>
          <CardDescription>Активная подписка вашей организации</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="flex items-center gap-2 text-lg font-semibold">
            {PLANS[currentPlan].name}
            <Badge variant="secondary">{formatRub(PLANS[currentPlan].priceRub)}/мес</Badge>
          </p>
          <p className="text-sm text-muted-foreground">{PLANS[currentPlan].description}</p>
        </CardContent>
      </Card>

      <div>
        <h2 className="mb-4 text-lg font-semibold">Доступные тарифы</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={cn(
                "relative flex flex-col rounded-xl border bg-card p-5",
                plan.highlight ? "border-brand-500/50 shadow-glow" : "border-border/60",
                plan.id === currentPlan && "ring-2 ring-brand-500/40"
              )}
            >
              {plan.highlight && (
                <Badge variant="brand" className="absolute -top-2.5 left-1/2 -translate-x-1/2 gap-1">
                  <Star className="h-3 w-3" /> Популярный
                </Badge>
              )}
              <h3 className="font-semibold">{plan.name}</h3>
              <p className="my-3">
                <span className="text-3xl font-bold">
                  {plan.priceRub === 0 ? "0₽" : formatRub(plan.priceRub)}
                </span>
                {plan.priceRub > 0 && <span className="text-sm text-muted-foreground">/мес</span>}
              </p>
              <ul className="mb-4 flex-1 space-y-2 text-sm">
                {plan.features.slice(0, 5).map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" />
                    {f}
                  </li>
                ))}
              </ul>
              <form action="/api/billing/checkout" method="POST">
                <input type="hidden" name="plan" value={plan.id} />
                <Button
                  variant={plan.highlight ? "brand" : "outline"}
                  type="submit"
                  className="w-full"
                  disabled={plan.id === currentPlan}
                >
                  {plan.id === currentPlan
                    ? "Текущий тариф"
                    : plan.priceRub === 0
                      ? "Понизить"
                      : "Подключить"}
                </Button>
              </form>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
