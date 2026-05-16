import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { db, schema } from "@/lib/db";
import { requireSession } from "@/lib/auth/server";
import { ArrowLeft, LayoutDashboard } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import type { BotSpec } from "@/lib/schemas/bot-spec";
import { GeneratedBotProjectSchema } from "@/lib/schemas/generated-bot-project";
import { BotChatEditor } from "@/components/dashboard/bot-chat-editor";
import { BotProjectPanel } from "@/components/dashboard/bot-project-panel";
import { BotRuntimeControls } from "@/components/dashboard/bot-runtime-controls";
import { BotRuntimeLogs } from "@/components/dashboard/bot-runtime-logs";
import { prettifyStoredAgentLog } from "@/lib/ai/agent-log-display";

export const dynamic = "force-dynamic";

export default async function BotDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();

  const orgs = await db
    .select()
    .from(schema.organization)
    .where(eq(schema.organization.ownerId, session.user.id))
    .limit(1);
  const org = orgs[0];
  if (!org) redirect("/dashboard");

  const bots = await db
    .select()
    .from(schema.bot)
    .where(and(eq(schema.bot.id, id), eq(schema.bot.organizationId, org.id)))
    .limit(1);
  const bot = bots[0];
  if (!bot) notFound();

  const spec = bot.spec as BotSpec | null;
  const projectParsed = GeneratedBotProjectSchema.safeParse(bot.generatedProject);
  const files = projectParsed.success ? projectParsed.data.files : [];
  const agentLogUi = bot.codegenAgentLog ? prettifyStoredAgentLog(bot.codegenAgentLog) : null;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/bots">
            <ArrowLeft className="h-4 w-4" />
            К списку ботов
          </Link>
        </Button>
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-2xl font-bold tracking-tight">{bot.name}</h1>
            <StatusBadge status={bot.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            {bot.description ?? "Без описания"} • Обновлён {formatDateTime(bot.updatedAt)}
          </p>
          {projectParsed.success ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Файлов в артефакте:{" "}
              <span className="font-medium text-foreground">{projectParsed.data.files.length}</span> · Python{" "}
              {projectParsed.data.python}
            </p>
          ) : null}
        </div>

        <BotRuntimeControls
          botId={bot.id}
          status={bot.status}
          hasStoredToken={Boolean(bot.encryptedToken)}
        />
      </div>

      <div className="mb-6 rounded-xl border border-border/70 bg-muted/20 px-4 py-3 text-sm leading-snug text-muted-foreground shadow-sm">
        <div className="flex gap-2">
          <LayoutDashboard className="mt-0.5 h-4 w-4 shrink-0 text-brand-400/90" aria-hidden />
          <div className="min-w-0 space-y-1">
            <p className="font-medium text-foreground">Как пользоваться страницей</p>
            <ul className="list-inside list-disc space-y-0.5 text-[13px]">
              <li>
                <strong className="font-medium text-foreground">Код</strong> — актуальный проект из базы (после правок во вкладке «Правки»
                страница сама подтянет новые файлы).
              </li>
              <li>
                <strong className="font-medium text-foreground">Правки</strong> — диалог с ИИ: описываете изменение, получаете дифф и краткий отчёт;
                если бот уже запущен, после сохранения выполняется попытка перезапуска контейнера.
              </li>
              <li>
                <strong className="font-medium text-foreground">Логи</strong> — вывод процесса и проверки sandbox при генерации.
              </li>
            </ul>
          </div>
        </div>
      </div>

      <Tabs defaultValue="code">
        <TabsList className="flex-wrap rounded-lg bg-muted/40 p-1">
          <TabsTrigger value="code">Код</TabsTrigger>
          <TabsTrigger value="chat">Правки</TabsTrigger>
          <TabsTrigger value="overview">Обзор</TabsTrigger>
          <TabsTrigger value="logs">Логи</TabsTrigger>
          <TabsTrigger value="metrics">Метрики</TabsTrigger>
          {spec ? <TabsTrigger value="spec">BotSpec</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="code" className="mt-4 min-w-0 outline-none">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle className="text-base">Проект (Python)</CardTitle>
              <CardDescription>
                {projectParsed.success
                  ? `Python ${projectParsed.data.python}, вход: ${projectParsed.data.entrypoint}`
                  : "Структура из шаблона или старый бот без артефакта — создайте заново или примените правку."}
              </CardDescription>
            </CardHeader>
            <CardContent className="min-w-0">
              <BotProjectPanel
                files={files}
                agentLog={agentLogUi}
                verifyLog={bot.codegenVerifyLog}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="chat" className="mt-4">
          <BotChatEditor botId={bot.id} />
        </TabsContent>

        <TabsContent value="overview" className="mt-4">
          <div className="flex flex-col gap-4">
            {projectParsed.success ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Проект (агент / Python)</CardTitle>
                  <CardDescription>
                    {projectParsed.data.python} · вход: {projectParsed.data.entrypoint}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <div>
                    <p className="font-medium">{projectParsed.data.name}</p>
                    <p className="mt-1 text-muted-foreground">{projectParsed.data.description}</p>
                    {projectParsed.data.summary ? (
                      <p className="mt-2 text-muted-foreground">{projectParsed.data.summary}</p>
                    ) : null}
                  </div>
                  {projectParsed.data.commandExamples && projectParsed.data.commandExamples.length > 0 ? (
                    <div>
                      <p className="mb-2 text-xs font-medium text-muted-foreground">Примеры команд</p>
                      <ul className="list-inside list-disc space-y-1">
                        {projectParsed.data.commandExamples.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {projectParsed.data.apiSmokeTests && projectParsed.data.apiSmokeTests.length > 0 ? (
                    <div>
                      <p className="mb-2 text-xs font-medium text-muted-foreground">
                        Проверка HTTP при генерации ({projectParsed.data.apiSmokeTests.length} URL)
                      </p>
                      <ul className="space-y-1 break-all font-mono text-xs text-muted-foreground">
                        {projectParsed.data.apiSmokeTests.map((t, i) => (
                          <li key={i}>
                            GET {t.url} → {t.expectedStatus ?? 200}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div>
                    <p className="mb-2 text-xs font-medium text-muted-foreground">Зависимости (requirements.txt)</p>
                    {(() => {
                      const raw = files.find(
                        (f) => f.path.replace(/\\/g, "/").replace(/^\/+/, "") === "requirements.txt"
                      )?.content;
                      const lines = raw ? parseRequirementsLines(raw) : [];
                      return lines.length ? (
                        <ul className="space-y-1 font-mono text-xs">
                          {lines.map((line, i) => (
                            <li key={i}>{line}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-muted-foreground">Не найдено в артефакте.</p>
                      );
                    })()}
                  </div>
                </CardContent>
              </Card>
            ) : null}

            {spec ? (
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Сцены (BotSpec)</CardTitle>
                    <CardDescription>{spec.scenes.length} сцен</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2 text-sm">
                      {spec.scenes.map((s) => (
                        <li
                          key={s.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-border/60 p-2"
                        >
                          <div>
                            <p className="font-medium">{s.name}</p>
                            <p className="text-xs text-muted-foreground">id: {s.id}</p>
                          </div>
                          <Badge variant="secondary">{s.handlers.length} handler</Badge>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Интеграции (BotSpec)</CardTitle>
                    <CardDescription>{spec.integrations.length} в спецификации</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2 text-sm">
                      {spec.integrations.map((i, idx) => (
                        <li key={idx} className="rounded-md border border-border/60 p-2">
                          <p className="font-medium">{i.kind}</p>
                        </li>
                      ))}
                      {spec.integrations.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Интеграций в спецификации нет.</p>
                      ) : null}
                    </ul>
                  </CardContent>
                </Card>
              </div>
            ) : projectParsed.success ? (
              <p className="text-sm text-muted-foreground">
                Этот бот собран из кода агента; сценарии и команды описаны во вкладке «Код» и в README проекта, а не в BotSpec.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Нет ни артефакта проекта, ни BotSpec. Создайте бота заново или откройте вкладку «Код».
              </p>
            )}
          </div>
        </TabsContent>

        <TabsContent value="logs" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Генерация и sandbox</CardTitle>
              <CardDescription>Генерация, проверка кода и работа контейнера в Telegram</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-4 pt-0">
              <BotRuntimeLogs botId={bot.id} />
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">
                  Что делал помощник при последней сборке кода
                </p>
                <pre className="max-h-[200px] overflow-auto rounded-md bg-muted/40 p-3 text-xs whitespace-pre-wrap text-foreground">
                  {agentLogUi ?? "—"}
                </pre>
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Проверка кода при генерации (Docker)</p>
                <pre className="max-h-[280px] overflow-auto rounded-md bg-muted/40 p-3 text-xs font-mono whitespace-pre-wrap">
                  {bot.codegenVerifyLog ?? "—"}
                </pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="metrics" className="mt-4">
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              Метрики появятся после первых сообщений в боте.
            </CardContent>
          </Card>
        </TabsContent>

        {spec ? (
          <TabsContent value="spec" className="mt-4">
            <Card>
              <CardContent className="p-0">
                <pre className="max-h-[500px] overflow-auto bg-muted/40 p-4 text-xs font-mono">
                  {JSON.stringify(spec, null, 2)}
                </pre>
              </CardContent>
            </Card>
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}

function parseRequirementsLines(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#") && !l.startsWith(";"));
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
