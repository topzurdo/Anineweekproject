# BotForge

> AI-конструктор production-ready ботов для Telegram (и в перспективе MAX, VK, Discord). Опиши задачу — получи готового бота с интеграциями, медиа, платежами и автоматическим восстановлением при сбоях.

См. полный план продукта и стратегию в [`plan.md`](./plan.md).

---

## Быстрый старт (dev)

### Требования
- Node.js 20+ (рекомендуется 22 LTS)
- Docker Desktop (для Postgres, Redis, sandbox)
- pnpm 9+ (или npm 10+)

### Установка
В корне проекта есть [`.npmrc`](./.npmrc) с `legacy-peer-deps=true` — так npm снимает конфликты peer-зависимостей (Next/React/Better-Auth/Drizzle). Если на Windows падает шаг с нативными скриптами (например `ssh2`), выполните: `npm install --ignore-scripts`.

```bash
# 1. Зависимости
pnpm install   # или: npm install

# 2. Поднять Postgres + Redis локально
docker compose up -d postgres redis

# 3. Скопировать env и задать секреты
cp .env.example .env.local
# Укажите BETTER_AUTH_SECRET и при необходимости GOOGLE_GENERATIVE_AI_API_KEY.
# Postgres в docker-compose проброшен на порт **5433**, чтобы не конфликтовать с локальным PostgreSQL на 5432.

# 4. Применить схему БД
npm run db:push

# 5. Запустить дев-сервер
npm run dev
```

Открыть [http://localhost:3000](http://localhost:3000).

---

## Структура проекта

```
botforge/
├── plan.md                     # Полный продуктовый и архитектурный план
├── docker-compose.yml          # Postgres + Redis для dev
├── src/
│   ├── app/                    # Next.js 15 App Router
│   │   ├── (marketing)/        # Лендинг, цены, FAQ
│   │   ├── (auth)/             # Логин, регистрация
│   │   ├── (app)/              # Личный кабинет, боты, настройки
│   │   └── api/                # API routes (auth, generate, bots, billing)
│   ├── components/
│   │   ├── ui/                 # shadcn/ui компоненты
│   │   ├── landing/            # Компоненты лендинга
│   │   └── dashboard/          # Компоненты ЛК
│   └── lib/
│       ├── ai/                 # AI клиент, system prompts, BotSpec generator
│       ├── code-gen/           # BotSpec → Python (aiogram) code generator
│       ├── templates/          # Библиотека шаблонов кода бота
│       ├── sandbox/            # Docker orchestrator для запуска ботов
│       ├── billing/            # ЮKassa, тарифы
│       ├── db/                 # Drizzle schema, миграции
│       ├── auth/               # Better-Auth setup
│       └── utils.ts
├── drizzle/                    # Сгенерированные миграции
└── public/                     # Статика
```

---

## Команды

```bash
pnpm dev              # Dev-сервер с Turbopack
pnpm build            # Production билд
pnpm start            # Запуск prod билда
pnpm lint             # ESLint
pnpm typecheck        # tsc --noEmit

pnpm db:generate      # Сгенерировать миграцию из схемы
pnpm db:push          # Push схемы в БД (dev)
pnpm db:migrate       # Применить миграции (prod)
pnpm db:studio        # Drizzle Studio (БД-браузер)
```

---

## AI (Google Gemini)

Единый провайдер: **Gemini** через `GEMINI_API_KEY` / `GOOGLE_GENERATIVE_AI_API_KEY`.

- **Vercel AI SDK** — legacy-превью BotSpec (`/api/generate`, `generateBotSpec`).
- **Gemini Interactions API** (`@google/genai`) — основной поток: `google_search`, `url_context`, `code_execution`, структурированный JSON проекта → проверка в Docker (`pip` + `compileall`).

См. переменные `AI_MODEL_*`, `GEMINI_INTERACTIONS_API_REVISION`, `GEMINI_VERIFY_PYTHON_IMAGE`, `CODEGEN_SKIP_DOCKER` в `.env.example`.

---

## Безопасность

- Боты клиентов запускаются в изолированных Docker контейнерах с gVisor (или Firecracker на v2).
- Cloudflare WAF + Turnstile на проде.
- Все секреты — через `.env`, никогда в Git.
- Bot tokens хранятся зашифрованными.

См. [`plan.md` раздел 9](./plan.md).

---

## Деплой

- **Фронт + API:** Vercel (бесплатный план достаточен для MVP) или self-hosted через Coolify/Dokku.
- **БД:** Neon (бесплатный план 0.5 GB) или Supabase.
- **Redis:** Upstash (free tier) или self-hosted на VPS.
- **Sandbox:** Hetzner CPX31 (~$25/мес) с Docker + gVisor.

См. [`plan.md` раздел 6.4](./plan.md).

---

## Лицензия

Proprietary. © 2026 BotForge.
