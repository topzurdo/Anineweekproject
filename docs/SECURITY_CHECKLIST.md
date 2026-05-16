# OWASP-aligned checklist (pre-release)

Use this before публичный запуск. Отметьте пункты по мере выполнения.

## Аутентификация и доступ

- Все мутации данных требуют сессию или подписанный контракт (mutation token, Turnstile там, где включено).
- Секреты только в переменных окружения / secret manager, не в Git.
- `BETTER_AUTH_SECRET` и ключи шифрования токенов ботов — длина и ротация по политике.

## API

- Rate limiting на дорогих endpoint’ах (`POST /api/bots`, patch, checkout, lifecycle и т.д.).
- Валидация входа через Zod; при 400 отдавать `details` для отладки клиентом.
- Webhook ЮKassa: проверка источника (`verifyWebhookSource`), повторная валидация платежа через API, **идемпотентность** по `payment_id` (таблица `billing_webhook_dedup`).

## Заголовки и клиент

- CSP, `X-Frame-Options`, `X-Content-Type-Options`, Referrer-Policy (см. `next.config.ts`).
- HSTS при заданном `APP_CANONICAL_HOST` в production.
- Нет `dangerouslySetInnerHTML` для пользовательского контента без санитизации.

## Sandbox

- Отдельный Docker-контейнер на бота; ограничение CPU/RAM через env.
- Опционально `SANDBOX_USE_RUNSC=true` при наличии gVisor runsc.
- Сеть: `SANDBOX_NETWORK` или осознанный default bridge (см. `docs/DEPLOY-SANDBOX.md`).

## Наблюдаемость

- Sentry: `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` в production.
- Структурированные события `serviceLog` для биллинга, PATCH, деплоя.
- `/api/health?ready=1` для readiness с проверкой Postgres.

## Зависимости

- Dependabot (`.github/dependabot.yml`), периодический `npm audit`.
- CI: `lint`, `typecheck`, `vitest`, `build`, smoke E2E.

## Данные пользователей

- PII минимум в БД; токены Telegram — зашифрованное хранение.
- Резервные копии БД по расписанию хостинга (вне кода).
