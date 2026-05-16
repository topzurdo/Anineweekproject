"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowRight, BookOpen, Terminal, ShieldCheck } from "lucide-react";

export function Hero() {
  return (
    <section className="relative border-b border-border">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,hsl(var(--muted)/0.35),transparent)]" />

      <div className="container mx-auto max-w-4xl px-4 pb-24 pt-20 sm:pt-28 md:pb-32">
        <div>
          <Link
            href="/#templates"
            className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Шаблоны и агентная сборка кода
          </Link>

          <h1 className="mt-8 text-balance text-4xl font-semibold tracking-tight sm:text-5xl md:text-6xl">
            Конструктор Telegram-ботов с проверкой в sandbox
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-pretty text-base text-muted-foreground sm:text-lg">
            Опишите задачу — Gemini Interactions с Google Search соберёт aiogram-проект; мы
            прогоняем <code className="rounded bg-muted px-1 py-0.5 font-mono text-sm">pip</code> и{" "}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-sm">compileall</code> в
            контейнере и при необходимости итеративно чинит код по логам.
          </p>

          <div className="mt-10 flex flex-col items-stretch gap-3 sm:flex-row sm:justify-center">
            <Button size="lg" asChild className="group">
              <Link href="/signup">
                Начать бесплатно
                <ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </Button>
            <Button variant="outline" size="lg" asChild>
              <Link href="/#templates">Каталог шаблонов</Link>
            </Button>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Terminal className="h-3.5 w-3.5" />
              Python 3.12 · aiogram 3
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" />
              Изолированная проверка в Docker
            </span>
          </div>
        </div>

        <div className="relative mx-auto mt-16 max-w-3xl border border-border bg-card shadow-sm">
          <div className="flex items-center gap-2 border-b border-border bg-muted/40 px-3 py-2">
            <div className="flex gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/40" />
              <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/40" />
              <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/40" />
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">botforge — new bot</span>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Запрос
            </p>
            <div className="mt-2 rounded border border-border bg-background p-4 font-mono text-sm leading-relaxed text-foreground">
              Бот для записи на маникюр: имя, телефон, услуга, время. Сохранить в Google Sheets и
              уведомить меня в Telegram.
            </div>
            <Button className="mt-4" size="sm" asChild>
              <Link href="/signup">Сгенерировать и проверить</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
