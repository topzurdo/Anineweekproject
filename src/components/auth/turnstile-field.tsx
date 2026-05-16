"use client";

import { useEffect, useRef, useState } from "react";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";

type Props = {
  onToken: (token: string) => void;
  className?: string;
};

/** Виджет Cloudflare Turnstile; без SITE_KEY не рендерится. */
export function TurnstileField({ onToken, className }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  useEffect(() => {
    if (!SITE_KEY) return;

    let cancelled = false;

    const loadScript = (): Promise<void> =>
      new Promise((resolve, reject) => {
        if (window.turnstile) {
          resolve();
          return;
        }
        const existing = document.querySelector('script[src*="turnstile/v0/api.js"]');
        if (existing) {
          existing.addEventListener("load", () => resolve(), { once: true });
          existing.addEventListener("error", () => reject(new Error("turnstile script")), { once: true });
          return;
        }
        const s = document.createElement("script");
        s.async = true;
        s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        s.onload = () => resolve();
        s.onerror = () => reject(new Error("turnstile script"));
        document.head.appendChild(s);
      });

    void (async () => {
      try {
        await loadScript();
      } catch {
        onTokenRef.current("");
        return;
      }
      if (cancelled || !containerRef.current || !window.turnstile) return;
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY,
        callback: (t: string) => onTokenRef.current(t),
        "error-callback": () => onTokenRef.current(""),
        "expired-callback": () => onTokenRef.current(""),
      });
      setReady(true);
    })();

    return () => {
      cancelled = true;
      const wid = widgetIdRef.current;
      widgetIdRef.current = null;
      if (wid && window.turnstile?.remove) window.turnstile.remove(wid);
    };
  }, []);

  if (!SITE_KEY) return null;

  return (
    <div
      ref={containerRef}
      className={className}
      data-ready={ready ? "1" : "0"}
      aria-label="Проверка Cloudflare Turnstile"
    />
  );
}

export function isTurnstileConfigured(): boolean {
  return Boolean(SITE_KEY);
}
