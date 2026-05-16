import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TEMPLATES } from "@/lib/templates";
import { ArrowRight } from "lucide-react";

export const metadata = { title: "Шаблоны" };

export default function TemplatesPage() {
  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight">Шаблоны</h1>
        <p className="text-sm text-muted-foreground">
          Готовые боты под популярные задачи. Выберите шаблон — он развернётся за минуту, потом
          допилите под себя через AI-чат.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {TEMPLATES.map((tpl) => (
          <Card key={tpl.id} className="flex h-full flex-col transition-all hover:border-brand-500/50">
            <CardHeader>
              <div className="mb-2 text-3xl">{tpl.emoji}</div>
              <CardTitle className="text-lg">{tpl.name}</CardTitle>
              <CardDescription>{tpl.description}</CardDescription>
            </CardHeader>
            <CardContent className="mt-auto flex items-center justify-between">
              <Badge variant="secondary">{tpl.category}</Badge>
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/bots/new?template=${tpl.id}`}>
                  Создать
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
