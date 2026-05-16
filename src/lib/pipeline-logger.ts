/**
 * Подробные логи пайплайна (генерация → verify → деплой).
 * Включение: BOTFORGE_PIPELINE_LOG=true или 1 (в .env / окружении процесса Next.js).
 */

function enabled(): boolean {
  const v = process.env.BOTFORGE_PIPELINE_LOG?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

export function pipelineLog(phase: string, message: string, data?: Record<string, unknown>): void {
  if (!enabled()) return;
  const ts = new Date().toISOString();
  const payload = data && Object.keys(data).length > 0 ? ` ${JSON.stringify(data)}` : "";
  console.info(`[botforge:${phase}] ${ts} ${message}${payload}`);
}
