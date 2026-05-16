"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Send, Sparkles, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ChatMessageBody } from "@/components/chat/simple-rich-text";
import { MAX_BOT_PATCH_INSTRUCTION_CHARS } from "@/lib/bots/patch-instruction-limit";

interface BotChatEditorProps {
  botId: string;
}

type TimelineEntry = { kind: string; title: string; subtitle?: string };

type FileDiffPayload = {
  path: string;
  status: "modified" | "added" | "removed";
  changes: Array<{ value: string; added?: boolean; removed?: boolean }>;
  truncated: boolean;
};

type ChatBlock =
  | { id: string; type: "user"; text: string }
  | { id: string; type: "assistant"; text: string }
  | { id: string; type: "trace"; lines: string[] }
  | { id: string; type: "timeline"; entries: TimelineEntry[] }
  | { id: string; type: "diff"; diffs: FileDiffPayload[] }
  | { id: string; type: "verify"; excerpt: string };

const STORAGE_V = 6;

function uid() {
  return globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function storageKey(botId: string) {
  return `bf-patch-chat-v${STORAGE_V}-${botId}`;
}

const INTRO_TEXT = `Привет! Напишите **обычными словами**, что изменить у бота: команды, ответы, кнопки, сценарии.

Если хотите — чтобы бот **понимал смысл сообщений** и подбирал ответ, а не только заранее заданный текст — тоже опишите здесь.

Всё ниже появляется **в этом же чате**: короткие шаги, затем сравнение файлов, как в современных редакторах с ИИ.

После успешной правки вкладка **«Код»** и статус контейнера на странице **обновятся автоматически**. Если бот уже запущен, мы попробуем **перезапустить Docker** с новым кодом и сообщим результат в конце ответа.`;

function parseNdjsonBuffer(buf: string): { events: unknown[]; rest: string } {
  const events: unknown[] = [];
  let start = 0;
  while (start < buf.length) {
    const nl = buf.indexOf("\n", start);
    if (nl === -1) break;
    const line = buf.slice(start, nl).trim();
    start = nl + 1;
    if (!line) continue;
    try {
      events.push(JSON.parse(line));
    } catch {
      /* */
    }
  }
  return { events, rest: buf.slice(start) };
}

function phaseUserLabel(phase: string): string {
  switch (phase) {
    case "gemini_start":
      return "Подключаемся к умному помощнику…";
    case "persist":
      return "Сохраняем правки в проекте…";
    case "redeploy":
      return "Если бот уже запущен — перезапускаем контейнер с новым кодом…";
    case "diff":
      return "Считаем, что поменялось в файлах…";
    default:
      return "Идёт обработка…";
  }
}

function redeployMarkdownSuffix(raw: unknown): string {
  if (!raw || typeof raw !== "object") return "";
  const r = raw as Record<string, unknown>;
  if (r.status === "skipped") {
    return "\n\n**Контейнер.** Бот не в режиме «работает», автоперезапуск не выполнялся. После следующего запуска подтянется свежий код.";
  }
  if (r.status === "ok") {
    return "\n\n**Контейнер.** Запущенный экземпляр пересобран с обновлёнными файлами.";
  }
  if (r.status === "error" && typeof r.error === "string") {
    const tail =
      typeof r.deployLog === "string" && r.deployLog.trim()
        ? `\n\nЖурнал:\n\n\`\`\`\n${r.deployLog.trim().slice(0, 3500)}\n\`\`\``
        : "";
    return `\n\n**Контейнер.** Не удалось автоматически перезапустить после правки: ${r.error}.${tail}`;
  }
  return "";
}

function patchErrorUserText(data: Record<string, unknown>): string {
  const base = typeof data.error === "string" ? data.error : "Запрос не выполнен.";
  const details = data.details;
  if (!details || typeof details !== "object") return base;
  const fe = (details as { fieldErrors?: Record<string, string[] | undefined> }).fieldErrors;
  const inst = fe?.instruction?.filter(Boolean);
  if (inst?.length) {
    return `${base}\n\n${inst.join(" ")}`;
  }
  return base;
}

function statusUserLabel(status: string): string {
  switch (status) {
    case "in_progress":
      return "Помощник ещё работает над задачей…";
    case "completed":
      return "Черновик ответа готов, проверяем код…";
    case "failed":
      return "На этом шаге что-то пошло не так.";
    default:
      return `Состояние: ${status}`;
  }
}

function softenAgentLine(line: string): string {
  const s = line.trim();
  if (s.startsWith("[google_search]")) {
    const rest = s.replace(/^\[[^\]]+]\s*/, "").trim();
    return rest ? `Поиск в интернете: ${rest}` : "Ищем подсказки в интернете.";
  }
  if (s.startsWith("[url_context]")) {
    const rest = s.replace(/^\[[^\]]+]\s*/, "").trim();
    return rest ? `Читаем открытую документацию: ${rest}` : "Сверяемся с открытыми страницами.";
  }
  if (s.startsWith("[code_execution]")) {
    const rest = s.replace(/^\[[^\]]+]\s*/, "").trim();
    return rest ? `Маленькая проверка в песочнице: ${rest}` : "Короткая проверка в песочнице…";
  }
  if (s.startsWith("[code_result]")) {
    const rest = s.replace(/^\[[^\]]+]\s*/, "").trim();
    return rest ? `Результат проверки: ${rest}` : "Получили результат проверки.";
  }
  if (s.startsWith("[model_output]")) return "Собираем обновлённые файлы проекта.";
  if (s.startsWith("[thought]")) return "Коротко продумываем план изменений…";
  return s;
}

function migrateLegacyMessages(raw: unknown): ChatBlock[] | null {
  if (!Array.isArray(raw)) return null;
  const out: ChatBlock[] = [];
  for (const p of raw) {
    if (!p || typeof p !== "object") continue;
    const o = p as Record<string, unknown>;
    if (o.type === "user" && typeof o.text === "string" && typeof o.id === "string") {
      out.push({ id: o.id, type: "user", text: o.text });
      continue;
    }
    if (o.type === "assistant" && typeof o.text === "string" && typeof o.id === "string") {
      out.push({ id: o.id, type: "assistant", text: o.text });
      continue;
    }
    if (typeof o.role === "string" && typeof o.content === "string") {
      if (o.role === "user") out.push({ id: uid(), type: "user", text: o.content });
      else if (o.role === "assistant") out.push({ id: uid(), type: "assistant", text: o.content });
    }
  }
  return out.length ? out : null;
}

function loadPersistedBlocks(botId: string): ChatBlock[] {
  try {
    const raw = localStorage.getItem(storageKey(botId));
    if (!raw) {
      return [{ id: uid(), type: "assistant", text: INTRO_TEXT }];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      (parsed as { v?: number }).v === STORAGE_V &&
      Array.isArray((parsed as { blocks?: unknown }).blocks)
    ) {
      const blocks = (parsed as { blocks: ChatBlock[] }).blocks;
      const ok =
        blocks?.filter((b): b is ChatBlock =>
          Boolean(b && typeof b === "object" && typeof (b as ChatBlock).id === "string" && typeof (b as ChatBlock).type === "string")
        ) ?? [];
      if (ok.length) return ok;
    }
    const migrated = migrateLegacyMessages(parsed);
    if (migrated?.length) return migrated;
  } catch {
    /* */
  }
  return [{ id: uid(), type: "assistant", text: INTRO_TEXT }];
}

function persistBlocks(botId: string, blocks: ChatBlock[]) {
  try {
    const serializable = blocks.map((b) => {
      if (b.type === "verify" && b.excerpt.length > 6000) {
        return { ...b, excerpt: `${b.excerpt.slice(0, 6000)}…` };
      }
      return b;
    });
    localStorage.setItem(storageKey(botId), JSON.stringify({ v: STORAGE_V, blocks: serializable }));
  } catch {
    /* quota */
  }
}

function ChatTraceBubble({ lines }: { lines: string[] }) {
  if (!lines.length) return null;
  return (
    <div className="max-w-[min(100%,56rem)] rounded-xl border border-sky-500/25 bg-sky-500/5 px-3 py-2.5">
      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-sky-200/90">Что делает помощник</p>
      <ul className="space-y-1 text-[13px] leading-snug text-muted-foreground">
        {lines.map((line, i) => (
          <li key={`${i}-${line.slice(0, 48)}`} className="flex gap-2">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-sky-400/70" aria-hidden />
            <span className="min-w-0 whitespace-pre-wrap break-words">{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ChatTimelineBubble({ entries }: { entries: TimelineEntry[] }) {
  if (!entries.length) return null;
  return (
    <div className="max-w-[min(100%,56rem)] rounded-xl border border-border/80 bg-card/80 px-3 py-2.5 shadow-sm">
      <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Шаги</p>
      <ul className="space-y-2">
        {entries.map((t, i) => (
          <li key={`${i}-${t.kind}`} className="rounded-lg border border-border/50 bg-muted/30 p-2">
            <div className="text-sm font-medium text-foreground">{t.title}</div>
            {t.subtitle ? (
              <p className="mt-1 max-h-36 overflow-auto text-[13px] leading-snug text-muted-foreground">{t.subtitle}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ChatDiffBubble({ diffs }: { diffs: FileDiffPayload[] }) {
  const [selectedPath, setSelectedPath] = useState<string>(() => diffs[0]?.path ?? "");

  useEffect(() => {
    setSelectedPath(diffs[0]?.path ?? "");
  }, [diffs]);

  const selected = useMemo(
    () => diffs.find((d) => d.path === selectedPath) ?? diffs[0] ?? null,
    [diffs, selectedPath]
  );

  if (!diffs.length) return null;

  return (
    <div className="max-w-[min(100%,56rem)] rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] px-3 py-2.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-200/90">Изменения в коде</p>
        <label className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          файл
          <select
            className="max-w-[min(100%,320px)] rounded-md border border-input bg-background px-2 py-1 text-[12px]"
            value={selected?.path ?? ""}
            onChange={(e) => setSelectedPath(e.target.value)}
          >
            {diffs.map((f) => (
              <option key={f.path} value={f.path}>
                {f.status === "added" ? "+" : f.status === "removed" ? "−" : "~"} {f.path}
                {f.truncated ? " …" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="max-h-[min(340px,40vh)] overflow-auto rounded-lg border bg-background/50 p-2 font-mono text-[11px] leading-relaxed">
        {selected ? (
          <div className="space-y-px">
            {selected.changes.flatMap((c, idx) =>
              String(c.value)
                .split("\n")
                .map((sub, j) => (
                  <div
                    key={`${idx}-${j}`}
                    className={cn(
                      "break-all whitespace-pre-wrap px-1.5 py-px",
                      c.added && "bg-emerald-500/18 text-emerald-100",
                      c.removed && "bg-red-500/18 text-red-100",
                      !c.added && !c.removed && "text-muted-foreground/95"
                    )}
                  >
                    {c.removed ? "− " : c.added ? "+ " : "  "}
                    {sub}
                  </div>
                ))
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ChatVerifyBubble({ excerpt }: { excerpt: string }) {
  if (!excerpt.trim()) return null;
  return (
    <details className="max-w-[min(100%,56rem)] rounded-xl border border-border/70 bg-muted/25 px-3 py-2">
      <summary className="cursor-pointer text-[12px] font-medium text-muted-foreground">
        Журнал проверки (для поддержки)
      </summary>
      <pre className="mt-2 max-h-[200px] overflow-auto whitespace-pre-wrap break-words font-mono text-[10px] text-muted-foreground">
        {excerpt}
      </pre>
    </details>
  );
}

export function BotChatEditor({ botId }: BotChatEditorProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatBlock[]>(() => loadPersistedBlocks(botId));
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const liveTraceRef = useRef<string[]>([]);
  const [liveTrace, setLiveTrace] = useState<string[]>([]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages(loadPersistedBlocks(botId));
  }, [botId]);

  useEffect(() => {
    persistBlocks(botId, messages);
  }, [botId, messages]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, liveTrace, loading]);

  const pushLiveTrace = useCallback((lines: string[]) => {
    const next = [...liveTraceRef.current, ...lines];
    liveTraceRef.current = next;
    setLiveTrace(next);
  }, []);

  const clearLiveTrace = useCallback(() => {
    liveTraceRef.current = [];
    setLiveTrace([]);
  }, []);

  const finalizeSuccessAppend = useCallback(
    (args: {
      summaryText: string;
      timeline: TimelineEntry[];
      fileDiffs: FileDiffPayload[];
      verifyExcerpt: string | null | undefined;
      redeploy?: unknown;
    }) => {
      const append: ChatBlock[] = [];

      const redeployMd = redeployMarkdownSuffix(args.redeploy);
      const fullSummary = `${args.summaryText}${redeployMd}`;

      const snap = [...liveTraceRef.current];
      clearLiveTrace();
      if (snap.length) {
        append.push({ id: uid(), type: "trace", lines: snap });
      }
      if (args.timeline?.length) {
        append.push({ id: uid(), type: "timeline", entries: args.timeline });
      }
      if (args.fileDiffs?.length) {
        append.push({ id: uid(), type: "diff", diffs: args.fileDiffs });
      }
      if (typeof args.verifyExcerpt === "string" && args.verifyExcerpt.trim()) {
        append.push({
          id: uid(),
          type: "verify",
          excerpt: args.verifyExcerpt.slice(0, 12_000),
        });
      }
      append.push({ id: uid(), type: "assistant", text: fullSummary });

      setMessages((prev) => [...prev, ...append]);

      const rs =
        args.redeploy && typeof args.redeploy === "object"
          ? (args.redeploy as { status?: string }).status
          : undefined;
      if (rs === "error") {
        toast.warning("Код обновлён, автоперезапуск контейнера не удался — см. текст ниже.");
      } else {
        toast.success("Готово");
      }

      router.refresh();
    },
    [clearLiveTrace, router]
  );

  const send = async () => {
    if (!input.trim() || loading) return;
    const text = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { id: uid(), type: "user", text }]);
    setLoading(true);
    clearLiveTrace();
    pushLiveTrace(["Отправили запрос, ждём ответ…"]);

    const fail = (userText: string) => {
      const snap = [...liveTraceRef.current];
      clearLiveTrace();
      setMessages((prev) => {
        const next = [...prev];
        if (snap.length) next.push({ id: uid(), type: "trace", lines: snap });
        next.push({ id: uid(), type: "assistant", text: userText });
        return next;
      });
    };

    try {
      const res = await fetch(`/api/bots/${botId}/patch?stream=1`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ instruction: text }),
      });

      const ct = res.headers.get("content-type") ?? "";

      if (ct.includes("ndjson") && res.ok && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let sawDone = false;

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const { events, rest } = parseNdjsonBuffer(buffer);
          buffer = rest;

          for (const ev of events) {
            if (!ev || typeof ev !== "object") continue;
            const e = ev as Record<string, unknown>;
            if (e.type === "gemini_progress") {
              const prev = (e.stepsPreview as string[] | undefined) ?? [];
              if (prev.length) pushLiveTrace(prev.map((x) => softenAgentLine(String(x))));
              else {
                const st = e.status;
                if (typeof st === "string") pushLiveTrace([statusUserLabel(st)]);
              }
            } else if (e.type === "phase") {
              const ph = e.phase;
              if (typeof ph === "string") pushLiveTrace([phaseUserLabel(ph)]);
            } else if (e.type === "error") {
              const msg = typeof e.message === "string" ? e.message : "Ошибка выполнения";
              toast.error("Не выполнено");
              fail(`**Не получилось.**\n\n${msg}`);
              setLoading(false);
              return;
            } else if (e.type === "done") {
              sawDone = true;
              if (!e.ok) {
                const msg = typeof e.summary === "string" ? e.summary : "Запрос не выполнен.";
                toast.error("Не выполнено");
                fail(`**Не получилось.**\n\n${msg}`);
                setLoading(false);
                return;
              }
              let summaryBody = "**Готово.** Мы обновили логику бота.";
              if (typeof e.summary === "string" && e.summary.trim()) {
                summaryBody += `\n\n${e.summary.trim()}`;
              }

              finalizeSuccessAppend({
                summaryText: summaryBody,
                timeline: Array.isArray(e.timeline) ? (e.timeline as TimelineEntry[]) : [],
                fileDiffs: Array.isArray(e.fileDiffs) ? (e.fileDiffs as FileDiffPayload[]) : [],
                verifyExcerpt:
                  typeof e.verifyLogExcerpt === "string" ? e.verifyLogExcerpt.slice(0, 12_000) : "",
                redeploy: "redeploy" in e ? e.redeploy : undefined,
              });
            }
          }
        }

        if (!sawDone) {
          toast.error("Связь прервалась");
          fail("**Ответ не пришёл до конца.** Попробуйте ещё раз.");
        }
        setLoading(false);
        return;
      }

      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        toast.error("Не выполнено");
        fail(`**Не выполнено.**\n\n${patchErrorUserText(data)}`);
      } else {
        const tl = Array.isArray(data.timeline) ? (data.timeline as TimelineEntry[]) : [];
        const fds = Array.isArray(data.fileDiffs) ? (data.fileDiffs as FileDiffPayload[]) : [];
        let summaryBody = "**Готово.** Мы обновили логику бота.";
        if (typeof data.summary === "string" && data.summary.trim()) {
          summaryBody += `\n\n${data.summary.trim()}`;
        }

        finalizeSuccessAppend({
          summaryText: summaryBody,
          timeline: tl,
          fileDiffs: fds,
          verifyExcerpt: typeof data.verifyLogExcerpt === "string" ? data.verifyLogExcerpt : "",
          redeploy: "redeploy" in data ? data.redeploy : undefined,
        });
      }
    } catch {
      toast.error("Сеть");
      fail("**Проблема с сетью.** Проверьте подключение и отправьте снова.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageSquare className="h-4 w-4 opacity-70" />
          Правки в чате
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Ответ помощника появляется ниже по мере выполнения: короткий ход работы, затем подсветка изменений в файлах и итог.
          Запущенный бот после сохранения правок получает новый контейнер там, где это возможно.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="max-h-[min(78vh,720px)] min-h-[260px] space-y-4 overflow-y-auto rounded-xl border border-border/50 bg-gradient-to-b from-muted/25 to-muted/10 p-3 shadow-inner md:p-4">
          {messages.map((m) =>
            m.type === "user" ? (
              <div key={m.id} className="ml-auto max-w-[92%] rounded-2xl rounded-tr-sm bg-brand-500/20 px-4 py-2.5 md:max-w-[82%]">
                <p className="m-0 whitespace-pre-wrap text-sm leading-relaxed text-foreground">{m.text}</p>
              </div>
            ) : m.type === "assistant" ? (
              <div key={m.id} className="max-w-[94%] rounded-2xl rounded-tl-sm bg-card px-4 py-2.5 shadow-sm md:max-w-[min(92%,52rem)]">
                <ChatMessageBody content={m.text} className="text-sm text-foreground" />
              </div>
            ) : m.type === "trace" ? (
              <ChatTraceBubble key={m.id} lines={m.lines} />
            ) : m.type === "timeline" ? (
              <ChatTimelineBubble key={m.id} entries={m.entries} />
            ) : m.type === "diff" ? (
              <ChatDiffBubble key={m.id} diffs={m.diffs} />
            ) : (
              <ChatVerifyBubble key={m.id} excerpt={m.excerpt} />
            )
          )}

          {liveTrace.length > 0 ? <ChatTraceBubble lines={liveTrace} /> : null}

          {loading ? (
            <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> Подождите…
            </div>
          ) : null}
          <div ref={chatEndRef} />
        </div>

        <div className="flex gap-2">
          <Textarea
            placeholder="Что хотите поменять? Например: «ответь понятнее на обычные вопросы» или «добавь /help»…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            rows={3}
            disabled={loading}
            className="min-w-0 resize-none"
          />
          <Button
            variant="brand"
            className="shrink-0 self-end"
            type="button"
            onClick={() => void send()}
            disabled={loading || !input.trim()}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
        <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <Sparkles className="h-3 w-3" /> Enter — отправить, Shift+Enter — новая строка. История в браузере. До{" "}
          {MAX_BOT_PATCH_INSTRUCTION_CHARS.toLocaleString("ru-RU")} символов в одном запросе (можно вставлять переписку и фрагменты кода).
        </p>
      </CardContent>
    </Card>
  );
}
