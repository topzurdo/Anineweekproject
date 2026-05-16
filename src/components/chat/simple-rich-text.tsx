"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Простые **выделения** и `кусочки кода`; без произвольного HTML. */
function renderInlinePieces(text: string, keySeed: number): ReactNode[] {
  const escaped = escapeHtml(text);
  const chunks = escaped.split(/(`[^`]{0,400}`|\*\*[\s\S]*?\*\*)/g);
  const out: ReactNode[] = [];
  for (let k = 0; k < chunks.length; k++) {
    const p = chunks[k];
    const key = `${keySeed}-${k}`;
    if (!p) continue;
    if (p.startsWith("**") && p.endsWith("**") && p.length >= 4) {
      const inner = p.slice(2, -2).replace(/\*\*/g, "");
      out.push(
        <strong key={key} className="font-semibold text-foreground">
          {inner}
        </strong>
      );
      continue;
    }
    if (p.startsWith("`") && p.endsWith("`") && p.length >= 2) {
      const inner = p.slice(1, -1);
      out.push(
        <code key={key} className={cn("mx-px rounded-md bg-muted/80 px-1.5 py-0.5 text-[13px]")}>
          {inner}
        </code>
      );
      continue;
    }
    out.push(p);
  }
  return out.length ? out : [escaped];
}

export function ChatMessageBody({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  const paragraphs = content.split(/\n\s*\n/);
  return (
    <div className={cn("space-y-2 text-[15px] leading-relaxed [&_strong]:tracking-tight", className)}>
      {paragraphs.map((para, pi) => {
        const rawLines = para.split("\n");
        return (
          <div key={pi} className="space-y-0.5">
            {rawLines.map((line, li) => (
              <p key={`${pi}-${li}`} className="m-0 min-h-[1.35em]">
                {renderInlinePieces(line.trimEnd(), pi * 1000 + li)}
              </p>
            ))}
          </div>
        );
      })}
    </div>
  );
}
