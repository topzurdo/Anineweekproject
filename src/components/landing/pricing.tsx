"use client";

import Link from "next/link";
import { Check, Star } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PLANS, PLAN_ORDER } from "@/lib/billing/plans";
import { formatRub, cn } from "@/lib/utils";

export function Pricing() {
  const plans = PLAN_ORDER.filter((p) => p !== "enterprise").map((id) => PLANS[id]);

  return (
    <section id="pricing" className="relative border-b border-border/40 py-20 md:py-28">
      <div className="container mx-auto px-4">
        <div className="mx-auto mb-16 max-w-2xl text-center">
          <h2 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Цены, которые{" "}
            <span className="text-gradient-brand">не кусаются</span>
          </h2>
          <p className="mt-4 text-balance text-muted-foreground md:text-lg">
            Старт за 499₽. Расти по мере роста бизнеса. Без скрытых платежей, отмена в один клик.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan, i) => (
            <motion.div
              key={plan.id}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.4, delay: i * 0.05 }}
              className={cn(
                "relative flex flex-col rounded-2xl border bg-card p-6 transition-all",
                plan.highlight
                  ? "border-brand-500/50 shadow-glow"
                  : "border-border/60 hover:border-brand-500/30"
              )}
            >
              {plan.highlight && (
                <Badge variant="brand" className="absolute -top-3 left-1/2 -translate-x-1/2 gap-1">
                  <Star className="h-3 w-3" /> Популярный
                </Badge>
              )}

              <div>
                <h3 className="text-lg font-semibold">{plan.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>
              </div>

              <div className="my-6">
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-bold tracking-tight">
                    {plan.priceRub === 0 ? "0₽" : formatRub(plan.priceRub)}
                  </span>
                  {plan.priceRub > 0 && <span className="text-sm text-muted-foreground">/мес</span>}
                </div>
              </div>

              <ul className="mb-6 flex-1 space-y-2.5">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <Button
                variant={plan.highlight ? "brand" : "outline"}
                className="w-full"
                asChild
              >
                <Link href={`/signup?plan=${plan.id}`}>
                  {plan.priceRub === 0 ? "Начать бесплатно" : "Оформить подписку"}
                </Link>
              </Button>
            </motion.div>
          ))}
        </div>

        <p className="mt-10 text-center text-sm text-muted-foreground">
          Нужен Enterprise-тариф или on-premise? Напишите на{" "}
          <a href="mailto:hello@botforge.ru" className="text-brand-400 hover:underline">
            hello@botforge.ru
          </a>
          .
        </p>
      </div>
    </section>
  );
}
