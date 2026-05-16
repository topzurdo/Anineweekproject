/** Только форматирование для UI — без Gemini SDK (безопасно импорт из RSC). */

/** Старые записи в БД с тегами вида [thought]; новые уже с маркерами «•». */
export function prettifyStoredAgentLog(log: string | null | undefined): string {
  if (!log?.trim()) return "";
  return log
    .split(/\r?\n/)
    .map((raw) => prettifyAgentLogLine(raw))
    .join("\n");
}

function prettifyAgentLogLine(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  if (s.startsWith("• ")) return s;
  if (s === "[model_output]" || /^\[model_output]\s*$/i.test(s)) {
    return "• Готово: собран финальный файл проекта.";
  }
  if (s === "[thought]" || /^\[thought]\s*$/i.test(s)) {
    return "• Продумали подход к задаче.";
  }
  if (s.startsWith("[google_search]")) {
    const rest = s.slice("[google_search]".length).trim();
    return rest ? `• Поиск в интернете: ${rest}` : "• Поиск в интернете";
  }
  if (s.startsWith("[url_context]")) {
    const rest = s.slice("[url_context]".length).trim();
    return rest ? `• Открытые страницы: ${rest.replace(/\s*\|\s*/g, ", ")}` : "• Открытые страницы справки";
  }
  if (s.startsWith("[code_execution]")) {
    const rest = s.slice("[code_execution]".length).trim();
    return rest ? `• Проверка в песочнице: ${rest}` : "• Короткая проверка в песочнице";
  }
  if (s.startsWith("[code_result]")) {
    const rest = s.slice("[code_result]".length).trim();
    return rest ? `• Результат проверки: ${rest}` : "• Результат проверки";
  }
  return raw.trimEnd();
}
