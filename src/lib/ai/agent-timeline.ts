/**
 * Преобразование «сырых» шагов Gemini Interactions в понятную ленту для UI.
 * Не включаем полный structured output модели — только метаданные инструментов.
 */

export type AgentTimelineKind =
  | "thought"
  | "google_search"
  | "url_context"
  | "code_execution"
  | "code_result"
  | "model_output";

export interface AgentTimelineEntry {
  kind: AgentTimelineKind;
  title: string;
  subtitle?: string;
}

function clip(s: string, max: number) {
  if (s.length <= max) return s;
  return `${s.slice(0, max)}…`;
}

/** Детерминированный разбор без JSON.stringify больших объектов целиком. */
export function stepsToTimeline(steps: unknown[] | undefined, opts?: { maxSubtitle?: number }): AgentTimelineEntry[] {
  const maxSub = opts?.maxSubtitle ?? 360;
  if (!steps?.length) return [];

  const out: AgentTimelineEntry[] = [];
  for (const s of steps) {
    if (typeof s !== "object" || s === null) continue;
    const t = (s as { type?: string }).type;
    if (!t) continue;

    if (t === "thought") {
      const ex =
        (s as { text?: string }).text ??
        (s as { reasoning?: string }).reasoning ??
        (s as { summary?: string }).summary;
      out.push({
        kind: "thought",
        title: "Думаем, как лучше сделать",
        subtitle: typeof ex === "string" ? clip(ex.trim(), maxSub) : undefined,
      });
      continue;
    }

    if (t === "google_search_call") {
      const queries = (s as { arguments?: { queries?: string[] } }).arguments?.queries ?? [];
      out.push({
        kind: "google_search",
        title: "Ищем подсказки в интернете",
        subtitle: queries.length ? clip(queries.join(" · "), maxSub) : undefined,
      });
      continue;
    }

    if (t === "url_context_call") {
      const urls = (s as { arguments?: { urls?: string[] } }).arguments?.urls ?? [];
      out.push({
        kind: "url_context",
        title: "Читаем открытые страницы справки",
        subtitle: urls.length ? clip(urls.slice(0, 5).join("\n"), maxSub) : undefined,
      });
      continue;
    }

    if (t === "code_execution_call") {
      const code = (s as { arguments?: { code?: string } }).arguments?.code ?? "";
      out.push({
        kind: "code_execution",
        title: "Коротко проверяем расчёт",
        subtitle: clip(code.replace(/\s+/g, " ").trim(), maxSub),
      });
      continue;
    }

    if (t === "code_execution_result") {
      const res = (s as { result?: unknown }).result;
      const text = typeof res === "string" ? res : "";
      out.push({
        kind: "code_result",
        title: "Результат проверки",
        subtitle: clip(text, maxSub),
      });
      continue;
    }

    if (t === "model_output") {
      out.push({ kind: "model_output", title: "Собираем обновление для вашего бота" });
      continue;
    }
  }

  return out;
}
