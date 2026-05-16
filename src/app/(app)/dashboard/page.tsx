import Link from "next/link";
import { eq, desc } from "drizzle-orm";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { db, schema } from "@/lib/db";
import { requireSession } from "@/lib/auth/server";
import { Bot as BotIcon, MessageSquare, Activity, Sparkles, ArrowRight } from "lucide-react";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await requireSession();

  // На MVP считаем, что у юзера одна organization (создаётся при первом обращении)
  const orgs = await db
    .select()
    .from(schema.organization)
    .where(eq(schema.organization.ownerId, session.user.id))
    .limit(1);

  let org = orgs[0];
  if (!org) {
    const inserted = await db
      .insert(schema.organization)
      .values({
        name: session.user.name ?? "Личный workspace",
        slug: `org-${session.user.id.slice(0, 8)}`,
        ownerId: session.user.id,
      })
      .returning();
    org = inserted[0]!;
  }

  const bots = await db
    .select()
    .from(schema.bot)
    .where(eq(schema.bot.organizationId, org.id))
    .orderBy(desc(schema.bot.updatedAt))
    .limit(5);

  const totalBots = bots.length;
  const runningBots = bots.filter((b) => b.status === "running").length;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Привет, {session.user.name?.split(" ")[0] ?? "друг"}</h1>
          <p className="text-sm text-muted-foreground">
            Тариф: <Badge variant="secondary">{org.plan}</Badge>
          </p>
        </div>
        <Button variant="brand" asChild>
          <Link href="/bots/new">
            <Sparkles className="h-4 w-4" />
            Создать бота
          </Link>
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Всего ботов</CardDescription>
            <CardTitle className="flex items-center gap-2 text-3xl">
              <BotIcon className="h-5 w-5 text-brand-400" />
              {totalBots}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Работают сейчас</CardDescription>
            <CardTitle className="flex items-center gap-2 text-3xl">
              <Activity className="h-5 w-5 text-emerald-500" />
              {runningBots}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Сообщений за месяц</CardDescription>
            <CardTitle className="flex items-center gap-2 text-3xl">
              <MessageSquare className="h-5 w-5 text-brand-400" />
              0
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card className="mt-8">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Последние боты</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/bots">
                Все боты
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {bots.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/60 p-10 text-center">
              <p className="mb-1 text-sm font-medium">У вас пока нет ботов</p>
              <p className="mb-5 text-xs text-muted-foreground">
                Создайте первого — это бесплатно и занимает 60 секунд.
              </p>
              <Button variant="brand" asChild>
                <Link href="/bots/new">Создать первого бота</Link>
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-border/40">
              {bots.map((bot) => (
                <li key={bot.id}>
                  <Link href={`/bots/${bot.id}`} className="flex items-center justify-between gap-3 px-2 py-3 hover:bg-accent/40">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{bot.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        Обновлён {formatDateTime(bot.updatedAt)}
                      </p>
                    </div>
                    <StatusBadge status={bot.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { variant: "default" | "secondary" | "success" | "warning" | "destructive"; label: string }> = {
    draft: { variant: "secondary", label: "Черновик" },
    generating: { variant: "warning", label: "Генерация" },
    deploying: { variant: "warning", label: "Деплой" },
    running: { variant: "success", label: "Работает" },
    stopped: { variant: "secondary", label: "Остановлен" },
    failed: { variant: "destructive", label: "Ошибка" },
    repairing: { variant: "warning", label: "Чинится" },
  };
  const item = map[status] ?? { variant: "secondary" as const, label: status };
  return <Badge variant={item.variant}>{item.label}</Badge>;
}
