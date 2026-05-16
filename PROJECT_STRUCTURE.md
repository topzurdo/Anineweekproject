# BotForge — структура проекта

> Сгенерировано как часть первоначального scaffold-а.

## Дерево

```
botforge/
├── plan.md                           # Полная стратегия и архитектура
├── README.md                         # Краткие инструкции по запуску
├── package.json                      # Зависимости и скрипты
├── tsconfig.json                     # TypeScript
├── next.config.ts                    # Next.js + security headers
├── tailwind.config.ts                # Tailwind + brand colors + анимации
├── postcss.config.mjs
├── components.json                   # shadcn/ui конфиг
├── drizzle.config.ts                 # Drizzle ORM
├── docker-compose.yml                # Postgres + Redis для dev
├── Dockerfile                        # Production билд приложения
├── .env.example                      # Шаблон env-переменных
├── .gitignore
├── .eslintrc.json
├── next-env.d.ts
│
├── infra/                            # Инфраструктура
│   ├── bot-runtime.Dockerfile        # Базовый образ для контейнеров клиентских ботов
│   ├── bot-runtime.requirements.txt  # Зависимости bot-runtime (Python/aiogram)
│   └── nginx.conf                    # Nginx-роутинг webhook'ов ботов
│
└── src/
    ├── middleware.ts                 # Защита приватных маршрутов
    │
    ├── app/                          # Next.js 15 App Router
    │   ├── layout.tsx                # Root layout (theme, fonts, metadata, OG)
    │   ├── page.tsx                  # Главная (landing)
    │   ├── globals.css               # Глобальные стили + темизация
    │   ├── not-found.tsx             # 404
    │   ├── robots.ts                 # SEO: robots.txt
    │   ├── sitemap.ts                # SEO: sitemap.xml
    │   ├── manifest.ts               # PWA manifest
    │   ├── icon.tsx                  # Динамическая favicon
    │   ├── opengraph-image.tsx       # OG-image для соцсетей
    │   │
    │   ├── (auth)/                   # Группа для auth страниц
    │   │   ├── layout.tsx
    │   │   ├── login/page.tsx
    │   │   └── signup/page.tsx
    │   │
    │   ├── (app)/                    # Группа для авторизованных
    │   │   ├── layout.tsx            # Sidebar + header + UserMenu
    │   │   ├── dashboard/page.tsx
    │   │   ├── bots/page.tsx
    │   │   ├── bots/new/page.tsx
    │   │   ├── bots/[id]/page.tsx
    │   │   ├── templates/page.tsx
    │   │   ├── settings/page.tsx
    │   │   ├── settings/layout.tsx
    │   │   └── settings/billing/page.tsx
    │   │
    │   ├── pricing/page.tsx          # Публичная страница цен
    │   │
    │   └── api/                      # REST endpoints
    │       ├── healthz/route.ts
    │       ├── auth/[...all]/route.ts   # Better-Auth handlers
    │       ├── generate/route.ts        # AI генерация без сохранения
    │       ├── bots/route.ts            # POST: создать бота
    │       ├── bots/[id]/route.ts       # GET/DELETE
    │       ├── bots/[id]/patch/route.ts # Чат-редактирование через AI
    │       ├── billing/checkout/route.ts
    │       └── billing/webhook/route.ts # ЮKassa webhook
    │
    ├── components/
    │   ├── theme-provider.tsx        # next-themes wrapper
    │   ├── site-header.tsx           # Хедер лендинга
    │   ├── site-footer.tsx           # Футер лендинга
    │   │
    │   ├── ui/                       # shadcn/ui компоненты
    │   │   ├── button.tsx
    │   │   ├── input.tsx
    │   │   ├── textarea.tsx
    │   │   ├── label.tsx
    │   │   ├── card.tsx
    │   │   ├── badge.tsx
    │   │   ├── separator.tsx
    │   │   ├── avatar.tsx
    │   │   ├── dropdown-menu.tsx
    │   │   ├── dialog.tsx
    │   │   ├── tabs.tsx
    │   │   ├── skeleton.tsx
    │   │   └── toaster.tsx
    │   │
    │   ├── landing/                  # Блоки лендинга
    │   │   ├── hero.tsx              # Hero с анимациями
    │   │   ├── features.tsx          # 9 фич с градиент-карточками
    │   │   ├── templates-showcase.tsx
    │   │   ├── pricing.tsx
    │   │   ├── faq.tsx
    │   │   └── cta.tsx
    │   │
    │   └── dashboard/                # ЛК-компоненты
    │       ├── sidebar.tsx
    │       ├── user-menu.tsx
    │       └── bot-chat-editor.tsx   # Чат для дотюнинга бота
    │
    └── lib/                          # Бизнес-логика
        ├── utils.ts                  # cn, formatRub, formatDate, ...
        ├── env.ts                    # Валидация и загрузка env
        │
        ├── db/
        │   ├── index.ts              # Drizzle client
        │   └── schema.ts             # Postgres schema (users, bots, ...)
        │
        ├── auth/
        │   ├── index.ts              # Better-Auth server instance
        │   ├── server.ts             # getServerSession / requireSession
        │   └── client.ts             # Better-Auth React клиент
        │
        ├── ai/
        │   ├── client.ts             # Gemini через Vercel AI SDK (legacy BotSpec)
        │   ├── gemini-interactions.ts # Interactions API: tools, structured JSON
        │   ├── codegen-agent.ts      # Агент генерации проекта + Docker verify
        │   ├── system-prompt.ts      # Промпты BotSpec + codegen
        │   └── generator.ts          # generateBotSpec, patchBotSpec (legacy)
        │
        ├── schemas/
        │   ├── bot-spec.ts           # Zod BotSpec (шаблоны / legacy)
        │   └── generated-bot-project.ts  # Артефакт агента (файлы проекта)
        │
        ├── code-gen/
        │   ├── index.ts              # Legacy: BotSpec → Python (шаблоны)
        │   └── spec-to-project.ts    # BotSpec → GeneratedBotProject
        │
        ├── templates/
        │   └── index.ts              # Каталог готовых шаблонов
        │
        ├── sandbox/
        │   ├── orchestrator.ts       # Docker оркестратор (gVisor isolation)
        │   └── verify-python-project.ts  # pip + compileall для codegen
        │
        └── billing/
            ├── plans.ts              # PLANS: free / start / pro / business / enterprise
            └── yookassa.ts           # ЮKassa клиент
```

## Ключевые принципы кода (соответствуют разделу 2 plan.md)

- **Основной поток:** агент пишет файлы Python + sandbox-проверка; BotSpec — для шаблонов и legacy.
- **Каждый бот — изолированный контейнер** с gVisor runtime (не голый Docker).
- **Каждое изменение бота — версия + Git-коммит** (через Gitea на v1).
- **Self-healing pipeline:** pm2 auto-restart → AI repair → Git rollback.
- **Prompt caching** через стабильный системный промпт (Gemini implicit caching).
- **Premium UI** через shadcn/ui + Framer Motion + Aceternity-inspired блоки.
- **Security by default:** Cloudflare WAF, CSRF/XSS, rate limiting, encrypted tokens.

## Что осталось сделать после `npm install`

1. `cp .env.example .env.local` и заполнить минимум:
   - `BETTER_AUTH_SECRET` — любая случайная строка ≥16 символов
   - `GEMINI_API_KEY` — для AI (Interactions + legacy BotSpec)
2. `docker compose up -d postgres redis`
3. `npm run db:push`
4. `npm run dev`
5. Открыть [http://localhost:3000](http://localhost:3000)
```
