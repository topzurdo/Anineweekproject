"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { TEMPLATES } from "@/lib/templates";
import { toast } from "sonner";
import { Loader2, Sparkles, ArrowLeft } from "lucide-react";
import { BOTFORGE_WEB_CLIENT_MARKER } from "@/lib/security/botforge-client-marker";
import { signBotForgeCreateBody } from "@/lib/security/client-bot-create-sign";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

const EXAMPLES = [
  "Бот для записи на маникюр. Имя, телефон, выбор услуги и времени. Сохрани в Google Sheets.",
  "FAQ-бот для онлайн-школы: расписание, оплата курса, контакты, ответ через GPT на любые вопросы.",
  "Бот-магазин шоколада ручной работы: каталог, корзина, оплата через ЮKassa, доставка.",
  "Бот для приёма заявок на психологические консультации. Спрашивает суть запроса, отправляет психологу в Telegram.",
];

export default function NewBotPage() {
  return (
    <Suspense fallback={null}>
      <NewBotForm />
    </Suspense>
  );
}

function NewBotForm() {
  const router = useRouter();
  const params = useSearchParams();
  const initialTemplate = params.get("template");

  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const idempotencyKeyRef = useRef(
    typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now())
  );
  const turnstileElRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  /** Для простого risk-сигнала (dwell / «человечность») */
  const pageLoadMsRef = useRef(Date.now());
  const interactionSignalsRef = useRef(0);

  const bumpInteraction = () => {
    interactionSignalsRef.current += 1;
  };

  useEffect(() => {
    if (initialTemplate) {
      const tpl = TEMPLATES.find((t) => t.id === initialTemplate);
      if (tpl) setPrompt(tpl.description);
    }
  }, [initialTemplate]);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    const el = turnstileElRef.current;
    if (!el) return;

    let cancelled = false;
    const existing = document.querySelector('script[src*="turnstile/v0/api.js"]');
    const script =
      existing instanceof HTMLScriptElement
        ? existing
        : (() => {
            const s = document.createElement("script");
            s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
            s.async = true;
            document.body.appendChild(s);
            return s;
          })();

    const render = () => {
      if (cancelled || !el || !window.turnstile) return;
      widgetIdRef.current = window.turnstile.render(el, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (t) => setTurnstileToken(t),
        "error-callback": () => setTurnstileToken(""),
      });
    };

    if (window.turnstile) render();
    else script.addEventListener("load", render);

    return () => {
      cancelled = true;
      script.removeEventListener("load", render);
      const wid = widgetIdRef.current;
      if (wid && window.turnstile?.remove) {
        try {
          window.turnstile.remove(wid);
        } catch {
          /* */
        }
      }
      widgetIdRef.current = null;
    };
  }, []);

  async function pollCreateJob(pollPath: string): Promise<boolean> {
    const maxMs = 15 * 60 * 1000;
    const started = Date.now();

    while (Date.now() - started < maxMs) {
      await new Promise((r) => setTimeout(r, 2500));
      const jr = await fetch(pollPath, { method: "GET", credentials: "same-origin" });
      const j = await jr.json().catch(() => ({}));

      if (!jr.ok) {
        toast.error(typeof j.error === "string" ? j.error : "Ошибка статуса задачи");
        return false;
      }

      if (j.status === "succeeded" && j.result && typeof (j.result as { botId?: string }).botId === "string") {
        router.push(`/bots/${(j.result as { botId: string }).botId}`);
        return true;
      }

      if (j.status === "failed") {
        toast.error(typeof j.errorMessage === "string" ? j.errorMessage : "Генерация не удалась");
        return false;
      }
    }

    toast.error("Превышено время ожидания очереди (15 минут). Запускайте отдельный worker или см. BOT_CREATE_USE_QUEUE.");
    return false;
  }

  async function onGenerate() {
    if (!initialTemplate && !prompt.trim()) {
      toast.error("Опишите, какой бот вам нужен");
      return;
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken.trim()) {
      toast.error("Пройдите проверку безопасности (кнопка ниже)");
      return;
    }
    setLoading(true);
    try {
      const authHeaders = {
        "Content-Type": "application/json",
        "X-BotForge-Client": BOTFORGE_WEB_CLIENT_MARKER,
      } as const;

      const mint = await fetch("/api/bots/mutation-token", { method: "POST", headers: { ...authHeaders } });
      const mintBody = await mint.json().catch(() => ({}));
      if (!mint.ok) {
        toast.error(typeof mintBody.error === "string" ? mintBody.error : "Не удалось получить токен создания");
        return;
      }
      const mutationToken = typeof mintBody.mutationToken === "string" ? mintBody.mutationToken : "";
      const signingKey = typeof mintBody.signingKey === "string" ? mintBody.signingKey : "";
      const userId = typeof mintBody.userId === "string" ? mintBody.userId : "";
      if (!mutationToken || !signingKey || !userId) {
        toast.error("Некорректный ответ сервера (токен / подпись)");
        return;
      }

      const replayNonce = crypto.randomUUID();

      const payload: Record<string, unknown> = {
        website: "",
        mutationToken,
      };
      payload.risk = {
        pageEnteredAtMs: pageLoadMsRef.current,
        interactionSignals: interactionSignalsRef.current,
        tzOffsetMin: new Date().getTimezoneOffset(),
      };
      if (TURNSTILE_SITE_KEY) payload.turnstileToken = turnstileToken;
      if (initialTemplate) payload.templateId = initialTemplate;
      if (prompt.trim()) payload.prompt = prompt.trim();

      const bodyStr = JSON.stringify(payload);

      const sigHeader = await signBotForgeCreateBody({
        signingKeyBase64Url: signingKey,
        rawBodyUtf8: bodyStr,
        userId,
        replayNonce,
      });

      const res = await fetch("/api/bots", {
        method: "POST",
        headers: {
          ...authHeaders,
          "Idempotency-Key": idempotencyKeyRef.current,
          "X-BotForge-Replay-Nonce": replayNonce,
          "x-botforge-signature": sigHeader,
        },
        body: bodyStr,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(typeof data.error === "string" ? data.error : "Не удалось создать бота");
        return;
      }

      if (res.status === 202 && data.queued && typeof data.pollUrl === "string") {
        toast.message("Задача в очереди, ждём воркер…");
        const ok = await pollCreateJob(data.pollUrl as string);
        if (ok) toast.success("Бот сгенерирован!");
        return;
      }

      if (typeof data.botId === "string") {
        toast.success("Бот сгенерирован!");
        router.push(`/bots/${data.botId}`);
        return;
      }

      toast.error("Неожиданный ответ сервера");
    } catch (err) {
      console.error(err);
      toast.error("Ошибка генерации");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/bots">
            <ArrowLeft className="h-4 w-4" />
            Назад к ботам
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Создать нового бота</CardTitle>
          <CardDescription>
            Опишите задачу — агент соберёт файлы Python (aiogram 3), проверит их в контейнере. Правки
            — через чат на странице бота.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="prompt" className="text-sm">
              Опишите бота
            </Label>
            <Textarea
              id="prompt"
              rows={6}
              placeholder="Например: бот для записи на услугу маникюра, который собирает имя, телефон, выбранную услугу и удобное время, и записывает всё в Google-таблицу."
              value={prompt}
              onChange={(e) => {
                bumpInteraction();
                setPrompt(e.target.value);
              }}
              disabled={loading}
              className="resize-none"
            />
            <p className="text-xs text-muted-foreground">
              Пишите так, как объяснили бы новому сотруднику. Чем конкретнее — тем точнее результат.
            </p>
          </div>

          <div>
            <p className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">Примеры</p>
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((ex, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    bumpInteraction();
                    setPrompt(ex);
                  }}
                  className="rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-brand-500/50 hover:text-foreground"
                >
                  {ex.slice(0, 60)}
                  {ex.length > 60 ? "…" : ""}
                </button>
              ))}
            </div>
          </div>

          {TURNSTILE_SITE_KEY ? (
            <div ref={turnstileElRef} className="flex min-h-[65px] justify-center" />
          ) : null}

          <Button
            type="button"
            variant="default"
            size="lg"
            onClick={() => {
              bumpInteraction();
              void onGenerate();
            }}
            disabled={loading}
            className="w-full"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Генерация и проверка (может занять 1–3 мин)
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Сгенерировать бота
              </>
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
