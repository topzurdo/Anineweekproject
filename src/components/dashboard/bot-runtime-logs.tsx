"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";

export function BotRuntimeLogs({ botId }: { botId: string }) {
  const [text, setText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/bots/${botId}/runtime-logs`);
      const data = await res.json().catch(() => ({}));
      setText(typeof data.logs === "string" ? data.logs : JSON.stringify(data, null, 2));
    } finally {
      setLoading(false);
    }
  }, [botId]);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Button type="button" variant="secondary" size="sm" disabled={loading} onClick={load}>
          {loading ? "Загрузка…" : "Показать логи контейнера"}
        </Button>
        <span className="text-xs text-muted-foreground">
          Последние строки stdout/stderr из Docker. Если текст пустой — подождите пару секунд после запуска и откройте снова.
        </span>
      </div>
      {text !== null && (
        <pre className="max-h-[280px] overflow-auto rounded-md bg-muted/40 p-3 text-xs font-mono whitespace-pre-wrap">
          {text || "—"}
        </pre>
      )}
    </div>
  );
}
