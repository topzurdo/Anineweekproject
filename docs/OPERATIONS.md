# Эксплуатация BotForge (runbook)

Краткий чеклист для staging/production.

## Процессы

| Компонент | Команда / примечание |
|-----------|----------------------|
| Веб | `npm run build` → `npm run start` (или платформенный runtime) |
| Очередь создания ботов | При `BOT_CREATE_USE_QUEUE=1`: отдельный процесс `npm run worker:bot-create` + доступный **Redis** |
| Redis | Обязателен для **единых rate limits** между репликами; при недоступности лимиты переходят в in-memory (логируется один раз как `rate_limit_redis_unavailable_using_memory`) |
| Postgres | `DATABASE_URL`; миграции: `npm run db:migrate` |

## Health

- **Liveness:** `GET /api/health` (или `?live=1`) — без запроса к БД.
- **Readiness:** `GET /api/health?ready=1` — проверка `SELECT 1`; **503**, если БД недоступна.

## Безопасность API

- Мутации (`POST`/`PUT`/`PATCH`/`DELETE`) под `/api/*`: если браузер присылает заголовок `Origin`, он должен совпадать с `NEXT_PUBLIC_APP_URL`, списком `EXTRA_ALLOWED_ORIGINS` или preview `https://$VERCEL_URL`.
- Исключения: `/api/billing/webhook`, `/api/auth/*` (внешние сервисы и OAuth).

## Переменные (см. `.env.example`)

- `EXTRA_ALLOWED_ORIGINS` — дополнительные origins через запятую (например второй домен или превью).
- `FEATURE_DEEP_RESEARCH_ENABLED` — без `1` маршрут Deep Research отвечает **404**.

## CSP (дорожная карта)

В `next.config.ts` для Next/React остаются `unsafe-inline` / `unsafe-eval`. Ужесточение — отдельная задача (nonce/hashes, убрать eval где возможно).
