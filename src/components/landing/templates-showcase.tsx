"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TEMPLATES } from "@/lib/templates";
import { ArrowRight } from "lucide-react";

export function TemplatesShowcase() {
  return (
    <section id="templates" className="relative border-b border-border/40 py-20 md:py-28">
      <div className="container mx-auto px-4">
        <div className="mx-auto mb-16 max-w-2xl text-center">
          <h2 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Готовые шаблоны под{" "}
            <span className="text-gradient-brand">ваши задачи</span>
          </h2>
          <p className="mt-4 text-balance text-muted-foreground md:text-lg">
            Не знаете, с чего начать? Выберите один из проверенных шаблонов — он развернётся за 30 секунд
            и его легко допилить под себя через чат с AI.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {TEMPLATES.map((template, i) => (
            <motion.div
              key={template.id}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.4, delay: i * 0.05 }}
            >
              <Card className="group h-full transition-all hover:border-brand-500/50 hover:shadow-glow">
                <CardHeader>
                  <div className="mb-2 text-3xl">{template.emoji}</div>
                  <CardTitle className="text-lg">{template.name}</CardTitle>
                  <CardDescription>{template.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase tracking-wider text-muted-foreground">
                      {template.spec.scenes.length} сцен •{" "}
                      {template.spec.scenes.reduce((sum, s) => sum + s.handlers.length, 0)} обработчиков
                    </span>
                    <Button variant="ghost" size="sm" asChild className="group/btn">
                      <Link href={`/signup?template=${template.id}`}>
                        Создать
                        <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover/btn:translate-x-0.5" />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        <div className="mt-12 text-center">
          <Button variant="outline" size="lg" asChild>
            <Link href="/signup">Создать бота с нуля по описанию</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
