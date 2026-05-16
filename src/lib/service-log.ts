/**
 * Структурированные события для прод-логов (деплой, webhook, PATCH).
 * Поиск по `scope`; при необходимости грузится в систему наблюдаемости.
 */

export type ServiceLogScope =
  | "billing_webhook"
  | "bot_patch"
  | "bot_deploy"
  | "checkout"
  /** Инфраструктура: Redis, лимиты, миграции */
  | "infra";

export function serviceLog(scope: ServiceLogScope, message: string, data?: Record<string, unknown>): void {
  console.info(
    JSON.stringify({
      ts: new Date().toISOString(),
      svc: scope,
      message,
      ...(data && Object.keys(data).length ? { data } : {}),
    })
  );
}
