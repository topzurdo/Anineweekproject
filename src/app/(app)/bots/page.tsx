import Link from "next/link";
import { eq, desc } from "drizzle-orm";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { db, schema } from "@/lib/db";
import { requireSession } from "@/lib/auth/server";
import { Bot, Plus } from "lucide-react";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function BotsPage() {
  const session = await requireSession();

  const orgs = await db
    .select()
    .from(schema.organization)
    .where(eq(schema.organization.ownerId, session.user.id))
    .limit(1);
  const org = orgs[0];

  const bots = org
    ? await db
        .select()
        .from(schema.bot)
        .where(eq(schema.bot.organizationId, org.id))
        .orderBy(desc(schema.bot.updatedAt))
    : [];

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Боты</h1>
          <p className="text-sm text-muted-foreground">Управление вашими Telegram-ботами</p>
        </div>
        <Button variant="brand" asChild>
          <Link href="/bots/new">
            <Plus className="h-4 w-4" />
            Создать бота
          </Link>
        </Button>
      </div>

      {bots.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 p-16 text-center">
            <Bot className="h-10 w-10 text-muted-foreground" />
            <h2 className="text-lg font-semibold">Пока нет ботов</h2>
            <p className="text-sm text-muted-foreground">
              Создайте первого — опишите задачу в одном поле, получите готового бота через минуту.
            </p>
            <Button variant="brand" asChild className="mt-2">
              <Link href="/bots/new">Создать первого бота</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {bots.map((bot) => (
            <Link key={bot.id} href={`/bots/${bot.id}`}>
              <Card className="h-full transition-all hover:border-brand-500/50 hover:shadow-glow">
                <CardContent className="p-5">
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <h3 className="line-clamp-1 font-semibold">{bot.name}</h3>
                    <StatusDot status={bot.status} />
                  </div>
                  <p className="line-clamp-2 text-sm text-muted-foreground">
                    {bot.description ?? "Без описания"}
                  </p>
                  <div className="mt-4 flex items-center justify-between text-xs">
                    <Badge variant="secondary">{bot.channel}</Badge>
                    <span className="text-muted-foreground">{formatDateTime(bot.updatedAt)}</span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function StatusDot({ status }: { status: string }) {
  const colorMap: Record<string, string> = {
    running: "bg-emerald-500",
    generating: "bg-amber-500 animate-pulse",
    deploying: "bg-amber-500 animate-pulse",
    repairing: "bg-amber-500 animate-pulse",
    stopped: "bg-muted-foreground",
    failed: "bg-rose-500",
    draft: "bg-muted-foreground",
  };
  const labelMap: Record<string, string> = {
    draft: "Черновик",
    generating: "Генерация",
    deploying: "Деплой",
    running: "Работает",
    stopped: "Остановлен",
    failed: "Ошибка",
    repairing: "Чинится",
  };
  const label = labelMap[status] ?? status;
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground" title={status}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${colorMap[status] ?? "bg-muted-foreground"}`} />
      <span className="truncate">{label}</span>
    </span>
  );
}
