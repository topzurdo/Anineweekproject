"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const INTERVAL_MS = 10 * 60 * 1000;

export function SessionHeartbeat() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname?.startsWith("/login")) return;

    let cancelled = false;
    const tick = async () => {
      if (cancelled) return;
      try {
        const res = await fetch("/api/session/heartbeat", { credentials: "include" });
        if (res.status === 401 && typeof window !== "undefined") {
          const next = encodeURIComponent(pathname || "/dashboard");
          window.location.href = `/login?redirect=${next}`;
        }
      } catch {
        /* сеть: молча пропускаем */
      }
    };

    void tick();
    const id = setInterval(tick, INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [pathname]);

  return null;
}
