import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowRight, Sparkles } from "lucide-react";

export function CTA() {
  return (
    <section className="relative overflow-hidden py-24 md:py-32">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-radial from-brand-500/15 via-transparent to-transparent" />
      <div className="container mx-auto px-4">
        <div className="relative mx-auto max-w-4xl overflow-hidden rounded-3xl border border-brand-500/30 bg-gradient-to-br from-brand-500/10 via-background to-purple-500/10 p-10 text-center shadow-glow md:p-16">
          <div className="pointer-events-none absolute -top-32 left-1/2 h-64 w-[600px] -translate-x-1/2 rounded-full bg-brand-500/30 blur-3xl" />
          <Sparkles className="mx-auto mb-4 h-8 w-8 text-brand-400" />
          <h2 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Сделай первого бота{" "}
            <span className="text-gradient-brand">прямо сейчас</span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-balance text-muted-foreground md:text-lg">
            Бесплатный тариф навсегда. Без карты. Без обязательств.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button variant="brand" size="xl" asChild>
              <Link href="/signup">
                Начать бесплатно
                <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
            <Button variant="outline" size="xl" asChild>
              <Link href="/#templates">Посмотреть шаблоны</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
