"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";

export interface BotProjectFile {
  path: string;
  content: string;
}

export function BotProjectPanel({
  files,
  agentLog,
  verifyLog,
  className,
}: {
  files: BotProjectFile[];
  agentLog?: string | null;
  verifyLog?: string | null;
  className?: string;
}) {
  const sorted = useMemo(
    () => [...files].sort((a, b) => a.path.localeCompare(b.path)),
    [files]
  );
  const [sel, setSel] = useState(() => sorted[0]?.path ?? "");
  const current = sorted.find((f) => f.path === sel);

  if (!sorted.length) {
    return (
      <p className="text-sm text-muted-foreground">
        Файлы проекта ещё не сгенерированы.
      </p>
    );
  }

  return (
    <div
      className={cn(
        "grid min-w-0 gap-4 lg:grid-cols-[minmax(0,240px)_minmax(0,1fr)]",
        className
      )}
    >
      <div className="min-w-0 rounded-lg border border-border bg-card">
        <p className="border-b border-border px-3 py-2.5 text-xs font-medium text-muted-foreground">
          Файлы ({sorted.length})
        </p>
        <div className="h-[420px] overflow-y-auto p-1">
          <ul className="text-sm">
            {sorted.map((f) => (
              <li key={f.path}>
                <button
                  type="button"
                  onClick={() => setSel(f.path)}
                  className={cn(
                    "w-full truncate rounded px-2 py-1.5 text-left font-mono text-xs hover:bg-muted",
                    sel === f.path && "bg-muted font-medium"
                  )}
                >
                  {f.path}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="min-h-0 min-w-0 space-y-4">
        <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-muted/20">
          <div
            className="border-b border-border bg-muted/30 px-3 py-2.5 text-xs text-muted-foreground"
            title={current?.path}
          >
            <span className="block truncate font-mono">{current?.path ?? "—"}</span>
          </div>
          <div className="max-h-[min(360px,60vh)] min-h-0 min-w-0 overflow-auto overscroll-contain">
            <pre className="m-0 w-max min-w-full p-3 text-xs font-mono leading-relaxed whitespace-pre">
              {current?.content ?? ""}
            </pre>
          </div>
        </div>

        {(agentLog || verifyLog) && (
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            {agentLog ? (
              <div className="min-w-0 rounded-lg border border-border bg-card p-3">
                <p className="mb-2 text-xs font-medium text-muted-foreground">
                  При последней сборке кода
                </p>
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-muted-foreground">
                  {agentLog}
                </pre>
              </div>
            ) : null}
            {verifyLog ? (
              <div className="min-w-0 rounded-lg border border-border bg-card p-3">
                <p className="mb-2 text-xs font-medium text-muted-foreground">Проверка sandbox</p>
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-muted-foreground">
                  {verifyLog}
                </pre>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
