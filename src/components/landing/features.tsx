"use client";

import { motion } from "framer-motion";
import {
  Sparkles,
  ShieldCheck,
  Zap,
  GitBranch,
  Wrench,
  Webhook,
  CreditCard,
  FileText,
  Bot,
} from "lucide-react";

const features = [
  {
    icon: Sparkles,
    title: "Опиши, не рисуй",
    description:
      "Одно поле ввода. Опишите бота естественным языком — AI сам спроектирует сцены, кнопки и обработчики. Не рисуйте блок-схемы часами.",
    accent: "from-brand-400 to-brand-700",
  },
  {
    icon: Zap,
    title: "Бот за 60 секунд",
    description:
      "От описания до работающего бота с webhook'ом — менее минуты. Никаких ручных деплоев, никакого VPS.",
    accent: "from-amber-400 to-orange-600",
  },
  {
    icon: ShieldCheck,
    title: "Изолированный sandbox",
    description:
      "Каждый бот запускается в отдельном Docker-контейнере с лимитами CPU/RAM. При возможности включается gVisor (runsc). Это надёжнее, чем запуск пользовательского кода прямо в процессе Node.",
    accent: "from-emerald-400 to-emerald-700",
  },
  {
    icon: GitBranch,
    title: "Версии и чат-патчи",
    description:
      "Проект бота сохраняется в вашем аккаунте (артефакты и история сборок в БД): правки через чат, диффы файлов и автоматический перезапуск контейнера там, где это настроено. Отдельный Git-репозиторий на бота запланирован в дорожной карте.",
    accent: "from-violet-400 to-violet-700",
  },
  {
    icon: Wrench,
    title: "Устойчивость сервиса",
    description:
      "Перезапуск контейнера после ошибок деплоя, логирование сборки и платежных событий. Расширенное self-healing (анализ логов → патч модели → откат) — в активной дорожной карте.",
    accent: "from-rose-400 to-rose-700",
  },
  {
    icon: Bot,
    title: "Медиа из коробки",
    description:
      "Фото, видео, кружки, голосовые, стикеры, документы. Inline-клавиатуры, reply-клавиатуры, меню команд — всё доступно AI при генерации.",
    accent: "from-cyan-400 to-cyan-700",
  },
  {
    icon: CreditCard,
    title: "ЮKassa из коробки",
    description:
      "Приём платежей в боте за две минуты. AI сам добавит правильные сцены и платёжные хендлеры под ваш кейс.",
    accent: "from-emerald-400 to-teal-700",
  },
  {
    icon: FileText,
    title: "RAG по PDF/DOCX",
    description:
      "Загрузите FAQ-документ — бот отвечает на основе него. Никаких ручных правок промптов. Опционально на тарифе Pro и выше.",
    accent: "from-blue-400 to-indigo-700",
  },
  {
    icon: Webhook,
    title: "Интеграции",
    description:
      "Google Sheets, HTTP Webhook, OpenAI/Gemini API, ЮKassa. На v2 — amoCRM, Bitrix24, GetCourse, Notion.",
    accent: "from-fuchsia-400 to-pink-700",
  },
];

export function Features() {
  return (
    <section id="features" className="relative border-b border-border/40 py-20 md:py-28">
      <div className="container mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.5 }}
          className="mx-auto mb-16 max-w-2xl text-center"
        >
          <h2 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Не очередной конструктор.{" "}
            <span className="text-gradient-brand">Поколение AI-first.</span>
          </h2>
          <p className="mt-4 text-balance text-muted-foreground md:text-lg">
            Агентная генерация кода, изолированные контейнеры, чат-патчи проекта и прозрачные лимиты тарифов.
            Отдельные Git-репы и расширенное self-healing — в дорожной карте премиум-продуктового плана.
          </p>
        </motion.div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {features.map((feature, i) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.4, delay: i * 0.04 }}
              className="group relative overflow-hidden rounded-2xl border border-border/60 bg-card/40 p-6 backdrop-blur transition-all hover:bg-card/80"
            >
              <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br p-0.5 shadow-sm">
                <div
                  className={`flex h-full w-full items-center justify-center rounded-[7px] bg-gradient-to-br ${feature.accent}`}
                >
                  <feature.icon className="h-5 w-5 text-white" />
                </div>
              </div>
              <h3 className="mb-2 text-base font-semibold">{feature.title}</h3>
              <p className="text-sm text-muted-foreground">{feature.description}</p>
              <div className="absolute inset-x-0 -bottom-px h-px bg-gradient-to-r from-transparent via-brand-500/40 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
