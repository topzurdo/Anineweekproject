# Sandbox (Docker) — требования для production

Сгенерированные боты запускаются через `dockerode` на хосте с Docker Engine (см. `src/lib/sandbox/orchestrator.ts`).

## Переменные окружения

| Переменная | Назначение |
|------------|------------|
| `DOCKER_SOCKET` | Путь к socket API. Linux: `/var/run/docker.sock`. Windows Desktop: обычно не задавайте — подставится `//./pipe/docker_engine`. |
| `BOT_RUN_PYTHON_IMAGE` | Образ с Python + pip (по умолчанию `python:3.12-slim`). |
| `SANDBOX_NETWORK` | Имя Docker network для контейнеров ботов. Пусто — сеть по умолчанию (bridge). Для изоляции: `docker network create botforge-sandbox` и укажите имя здесь. |
| `SANDBOX_USE_RUNSC` | `true` / `1`, если runtime Docker настроен на **gVisor runsc**; на Docker Desktop чаще недоступно. |
| `SANDBOX_MAX_MEMORY_MB` / `SANDBOX_MAX_CPU` | Лимиты контейнера. |

## Типичное предупреждение в логах

`Сеть Docker "botforge-sandbox" не найдена` — задайте верное `SANDBOX_NETWORK` или оставьте пустым для default network; либо создайте сеть вручную.

## Health

- **Liveness:** `GET /api/health` или `GET /api/health?live=1` — процесс отвечает без БД.
- **Readiness:** `GET /api/health?ready=1` — выполняется `SELECT 1` к Postgres (`503`, если БД недоступна).

## CI

В GitHub Actions build и smoke-тест не поднимают реальный Postgres/Docker для ботов — проверяется только ответ без `ready=1`.
