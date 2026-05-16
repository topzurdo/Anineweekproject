"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/** Глобальные ошибки рендеринга App Router (см. Sentry Next.js manual setup). */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="ru">
      <body className="min-h-screen bg-background p-8 text-foreground antialiased">
        <h2 className="mb-4 text-xl font-semibold">Сборка приложения упала при отображении страницы</h2>
        <p className="mb-6 max-w-lg text-muted-foreground">
          Сообщите в поддержку, если это повторяется. Вы можете попробовать перезагрузить представление ниже.
        </p>
        <button type="button" className="rounded-md border px-4 py-2 text-sm font-medium hover:bg-accent" onClick={() => reset()}>
          Перезапустить
        </button>
      </body>
    </html>
  );
}
