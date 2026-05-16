# BotForge: пайплайн генерации бота, sandbox и рекомендации

Документ описывает полный путь от запроса пользователя до запущенного Telegram-бота, переменные окружения, типичные сбои и направления улучшения **качества генерации**, **безопасности** и **производительности**.

---

## 1. Пошаговый поток (что происходит и где в коде)

### 1.1 Создание бота (`POST /api/bots`)

| Шаг | Что делает | Файлы |
|-----|------------|--------|
| 1 | Авторизация, валидация тела (`prompt` или `templateId`) | `src/app/api/bots/route.ts` |
| 2 | Организация и лимит ботов по тарифу | `route.ts`, `src/lib/billing/plans.ts` |
| 3a | **Шаблон**: BotSpec → детерминированный `generatedProject` | `botSpecToGeneratedProject` в `src/lib/code-gen/spec-to-project.ts` |
| 3b | **Prompt**: агент Gemini Interactions → JSON проекта → Docker verify (цикл retry) | `runBotCodegenAgent` в `src/lib/ai/codegen-agent.ts` |
| 4 | Запись `generationJob`, вставка строки `bot` (spec, generatedProject, логи агента/verify) | `route.ts`, `src/lib/db/schema.ts` |

### 1.2 Агент кодогенерации (`runBotCodegenAgent`)

| Шаг | Что делает | Файлы |
|-----|------------|--------|
| 1 | Цикл до `CODEGEN_VERIFY_MAX_RETRIES` попыток | `codegen-agent.ts` |
| 2 | Вызов Gemini **Interactions**: `systemInstruction` + `input`, инструменты `google_search`, `url_context`, `code_execution` | `src/lib/ai/gemini-interactions.ts` |
| 3 | Ожидание `status === "completed"`, polling `interactions.get` | `gemini-interactions.ts` |
| 4 | Из шагов извлекается последний `model_output` (JSON по схеме проекта) | `extractLastModelOutputText` |
| 5 | Валидация Zod: `GeneratedBotProjectSchema`, обязательные пути `main.py`, `requirements.txt`, `README.md` | `src/lib/schemas/generated-bot-project.ts` |
| 6 | **Docker verify**: pip install, `ast.parse`, опционально HTTP GET по `apiSmokeTests` | `src/lib/sandbox/verify-python-project.ts` |
| 7 | При ошибке verify — следующий запрос с `previous_interaction_id` и текстом лога (префикс `BOT_CODEGEN_SANDBOX_FIX_PREFIX`) | `src/lib/ai/system-prompt.ts` |

### 1.3 Проверка в Docker (`verifyPythonProjectInDocker`)

| Шаг | Что делает | Примечание |
|-----|------------|------------|
| 1 | Временная директория, запись файлов проекта | `requirements.txt` проходит через `sanitizeRequirementsTxtForPip` (убираются `--hash` / `--require-hashes`) |
| 2 | При `CODEGEN_HTTP_SMOKE` и непустом `apiSmokeTests` — файл `.botforge-api-smoke.json` | до 5 URL, только http(s) |
| 3 | Контейнер: `pip install` с увеличенным таймаутом и retries | `src/lib/sandbox/verify-python-project.ts`, `src/lib/sandbox/orchestrator.ts` (аналогично при **run**) |
| 4 | Python: обход `*.py`, только синтаксис (`ast.parse`) | без запуска aiogram |
| 5 | Опционально: urllib GET smoke-тесты | не заменяет e2e в Telegram |

Отключение: `CODEGEN_SKIP_DOCKER=true` — verify пропускается.

### 1.4 Запуск бота в Telegram (`POST /api/bots/[id]/lifecycle`)

| Действие | Что делает |
|----------|------------|
| `start` / `restart` | Остановка старых контейнеров по имени и по `deployment.containerId`, затем `deployGeneratedBotContainer` |
| Деплой | Каталог `%TEMP%/botforge-bot-runs/<botId>`, снова санитаризация `requirements.txt`, `pip install`, `python ...entrypoint`, сеть из `SANDBOX_NETWORK` или bridge |

Файл: `src/lib/sandbox/orchestrator.ts`, `src/app/api/bots/[id]/lifecycle/route.ts`.

### 1.5 Удаление бота (`DELETE /api/bots/[id]`)

Очистка Docker (`removeBotContainerByName`, stop/remove по последнему deployment), затем `DELETE` строки `bot` (каскадом метрики, деплои, generation jobs с `onDelete` как в схеме).

Файл: `src/app/api/bots/[id]/route.ts`.

---

## 2. Переменные окружения (сводка)

| Переменная | Назначение |
|------------|------------|
| `GEMINI_API_KEY` / `GOOGLE_GENERATIVE_AI_API_KEY` | Доступ к Gemini |
| `AI_MODEL_INTERACTIONS` | Модель для Interactions |
| `GEMINI_INTERACTIONS_API_REVISION` | Заголовок Api-Revision |
| `GEMINI_VERIFY_PYTHON_IMAGE` | Образ для verify |
| `CODEGEN_SKIP_DOCKER` | Пропуск verify/части sandbox |
| `CODEGEN_VERIFY_MAX_RETRIES` | Число итераций «модель → verify» |
| `CODEGEN_HTTP_SMOKE` | Выполнять ли GET по `apiSmokeTests` в verify |
| `DOCKER_SOCKET` | Сокет Docker (Windows: `//./pipe/docker_engine`) |
| `SANDBOX_NETWORK` | Имя существующей сети или пусто = bridge |
| `BOT_RUN_PYTHON_IMAGE` | Образ для **запуска** сгенерированного бота |
| `BOTFORGE_PIPELINE_LOG` | **`true` / `1`** — подробные логи пайплайна в stdout сервера |
| `BOT_TOKEN_ENCRYPTION_KEY` | Опционально: отдельный секрет для AES токенов ботов (см. `bot-token-crypto.ts`) |
| `TURNSTILE_SECRET_KEY` | Опционально: серверная проверка Turnstile при создании бота |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Публичный ключ виджета Turnstile (только клиент) |
| `APP_CANONICAL_HOST` | Канонический хост для HSTS в production (например `app.example.com`) |

---

## 3. Подробные логи в рантайме

При **`BOTFORGE_PIPELINE_LOG=true`** в процессе Next.js в stdout пишутся строки с префиксами:

- **`[botforge:codegen]`** — старт/конец `runBotCodegenAgent` и `patchGeneratedBotProject`, каждый вызов Gemini (`interactionId`, `geminiMs`, токены), каждый прогон Docker verify (`verifyMs`, `ok`, размер лога, число smoke URL).
- **`[botforge:verify]`** — пропуск при `CODEGEN_SKIP_DOCKER`, старт контейнера verify (число файлов, smoke, образ), результат (`exitCode`, `totalMs`) или ошибка Docker.
- **`[botforge:deploy]`** — подготовка каталога, `createContainer` / ранний выход контейнера / успешный `running` (время от старта деплоя).
- **`[botforge:api.bots]`** — после вставки строки бота: `mode` (`template` | `prompt-codegen`), опционально `generationMs`.

В лог не попадают полные тексты пользовательских промптов — только длины и технические идентификаторы.

---

## 4. Типичные сбои и смысл

| Симптом | Вероятная причина |
|---------|-------------------|
| `pip ReadTimeout` / DNS в контейнере | Сеть Docker / PyPI; увеличены таймауты и retries; проверить DNS хоста |
| Hash mismatch в pip | Модель вставила `--hash` в requirements; санитаризация при записи + промпт |
| «Cannot find asset: LTC» | Тикер передан в API как id; в промпте зафиксирован резолв через CoinGecko `/search` или `coins/list` |
| `network botforge-sandbox not found` | В `.env` указана несуществующая сеть; см. `resolveSandboxNetworkMode` в orchestrator |
| Пустой обзор без BotSpec | Агентные боты без `spec`; вкладка «Обзор» показывает блок «Проект (агент)» из `generatedProject` |

---

## 5. Как улучшить **генерацию**

1. **Двухфазная генерация**: черновик JSON → отдельный «review» interaction только на контракты API и примеры URL.  
2. **Золотые тесты**: для классов задач (крипто, погода) хранить эталонные фрагменты (резолв id, обработка 429).  
3. **Eval**: периодически прогонять N промптов и метрики: доля успешного verify, доля успешного smoke, ручная оценка ответов.  
4. **Узкий режим**: опционально отключать `code_execution` в пользу большего числа `url_context` для API-доков.  
5. **Фиксация модели**: для продакшена закрепить версию модели и ревизии API, чтобы не ловить регрессии.

---

## 6. Безопасность — кратко

Ниже детальная архитектура и контрмеры. Реализованные в коде вещи (rate limit, heartbeat, опциональный Turnstile, отдельный ключ шифрования токенов бота, заголовки) отражены в исходниках и в `.env.example`.

---

## 7. Как улучшить **производительность**

1. **Кэш промпта**: длинный стабильный `systemInstruction` даёт implicit caching у провайдера — править реже мелкими правками.  
2. **Параллелизм**: не поднимать несколько тяжёлых verify на один хост без очереди; при нагрузке — job queue (Redis/BullMQ) для генерации.  
3. **Образы**: предпрогретый образ с предустановленным `aiogram` + `httpx` для укорочения `pip install` в verify/run (сборка `botforge/verify-runtime`).  
4. **Частичный verify**: быстрый проход только `main.py` + deps на первой итерации, полный — на последней (компромисс точность/скорость).  
5. **Smoke**: отключать `CODEGEN_HTTP_SMOKE` в CI без интернета; в проде включать выборочно.

---

## 8. Архитектура безопасности (Security)

### 8.1 Ограничения (честная модель)

Целенаправленный атакующий с headless-браузером, реальной сессией и обходом CAPTCHA **не устраняется** только кодом приложения. Цель BotForge — **многослойная защита**: снизить массовый скрейп API, брутфорс, злоупотребление дорогими вызовами Gemini/Docker, утечки секретов и типовые веб-уязвимости.

### 8.2 Модель угроз

- Массовый парсинг JSON API без браузера (скрипты, `curl`).
- Угон или кража cookie сессии (XSS, фишинг, вредоносное расширение).
- Утечка БД или бэкапов (читаемость `encryptedToken`, промпты).
- Злоупотребление `POST /api/bots` и lifecycle (стоимость и нагрузка).
- XSS / injection в UI, clickjacking (частично закрыто заголовками).

### 8.3 «Шифрование ответов» и данные

- **По сети**: основной механизм — **HTTPS** в продакшене; рекомендуется **HSTS** при известном каноническом хосте (`APP_CANONICAL_HOST` в конфиге заголовков).
- **Тело HTTP-ответов** не шифруется отдельной «кастомной обёрткой» — это ломает стандартные клиенты. Вместо этого: **минимизировать поля** в JSON (не отдавать `encryptedToken`, `spec` целиком где не нужно).
- **At-rest**: токен Telegram бота хранится как **AES-256-GCM** (`src/lib/bot-token-crypto.ts`). По умолчанию ключ выводится из `BETTER_AUTH_SECRET`; рекомендуется задать отдельный **`BOT_TOKEN_ENCRYPTION_KEY`** (произвольная секретная строка; внутри усекается до 32 байт SHA-256). Старые записи при смене ключа расшифровываются **fallback** на прежний способ.
- **Промпты** в `generationJob`: не вставляйте в описание бота секреты (ключи API, пароли); при компрометации БД текст промпта всё равно читаем.

### 8.4 Транспорт и заголовки

- Базовые заголовки: см. `next.config.ts` (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).
- В production при настройке домена: **Strict-Transport-Security** (см. env в `.env.example`).
- **Content-Security-Policy** (CSP) — умеренная политика для Next.js и опционального Turnstile; при добавлении новых внешних скриптов политику нужно расширять.

### 8.5 Heartbeat (три уровня)

1. **Сессия / UX**: `GET /api/session/heartbeat` — возвращает 200, если сессия валидна; клиент в shell приложения дергает эндпоинт каждые ~10 минут (не трогая тяжёлые страницы). Не продлевает срок cookie сам по себе — только проверка «ещё залогинен».
2. **Runtime ботов** (roadmap): периодический опрос Docker (`inspect`) или health-port контейнера — вынести в оркестратор/воркер.
3. **Инфраструктура**: liveness/readiness для процесса Next.js — за балансировщиком/Kubernetes, не в этом репозитории.

### 8.6 Анти-автоматизация и анти-парсинг

Реализовано или задокументировано:

- **Rate limiting** (Redis + in-memory fallback): лимиты на `POST /api/bots`, `POST /api/generate`, `POST /api/bots/[id]/lifecycle` — см. `src/lib/rate-limit.ts`.
- **Idempotency-Key** (заголовок): при повторе того же ключа в течение окна возвращается тот же `botId` для успешного создания (защита от дублей при обрыве сети).
- **Honeypot-поле** `website` в теле создания бота — должно быть пустым; заполнение типично ботами.
- **Cloudflare Turnstile** (опционально): если заданы `TURNSTILE_SECRET_KEY` и `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, сервер проверяет токен при создании бота.

Дополнительно (инфра / ручная настройка):

- **WAF**, Bot Fight Mode, географические правила — на CDN (Cloudflare и т.д.).
- **CSRF**: для cookie-сессий помогает SameSite; для кросс-доменных сценариев — отдельные токены.
- Эвристики User-Agent / интервалов — слабый слой, не основа защиты.

### 8.7 Чеклист перед продакшеном

- Только HTTPS, корректный `NEXT_PUBLIC_APP_URL` / `BETTER_AUTH_URL`.
- Уникальный длинный `BETTER_AUTH_SECRET`; по возможности отдельный `BOT_TOKEN_ENCRYPTION_KEY`.
- Рабочий **Redis** для rate limit в многоинстансовой среде.
- `GEMINI_API_KEY` и секреты Turnstile не в клиентском бандле (только `NEXT_PUBLIC_*` для site key).
- Логи без токенов и без полных промптов в общедоступных sink’ах.
- Регулярные обновления зависимостей и образов Docker.

---

## 9. Связанные исходники (быстрая навигация)

- Промпт агента: `src/lib/ai/system-prompt.ts` (`BOT_CODEGEN_SYSTEM_PROMPT`)  
- Interactions: `src/lib/ai/gemini-interactions.ts`  
- Схема проекта: `src/lib/schemas/generated-bot-project.ts`  
- Санитаризация requirements: `src/lib/sandbox/sanitize-requirements.ts`  
- Логирование пайплайна: `src/lib/pipeline-logger.ts`  
- Rate limit: `src/lib/rate-limit.ts`  
- Turnstile: `src/lib/turnstile.ts`  
- Шифрование токена бота: `src/lib/bot-token-crypto.ts`  
- Heartbeat сессии: `src/app/api/session/heartbeat/route.ts`  
- UI бота: `src/app/(app)/bots/[id]/page.tsx`  

При изменении поведения обновляйте этот файл, чтобы он оставался «живым» описанием системы.
