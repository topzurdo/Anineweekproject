"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const faqs = [
  {
    q: "Чем BotForge отличается от Salebot, BotHelp, Quescha?",
    a: "Все эти конструкторы — про рисование блок-схем. BotForge — про AI-генерацию готовых проектов с проверкой в sandbox. Изоляция через Docker на бота, чат-патчи кода из кабинета. Расширенное автоисправление после сбоев развивается в продукте.",
  },
  {
    q: "Нужно ли уметь программировать?",
    a: "Нет. Опишите бота на русском в одном поле — AI всё сделает. Если захотите дотюнить, можно править через чат: «добавь команду /price», «при /start пришли фото приветствия».",
  },
  {
    q: "Какие мессенджеры поддерживаются?",
    a: "На старте — Telegram (включая медиа: фото, видео, кружки, голосовые, документы, inline и reply клавиатуры). На v2 добавим MAX, VK, Discord. WhatsApp Cloud API — на v3 (требует верификации Meta).",
  },
  {
    q: "Где запускаются мои боты?",
    a: "На инфраструктуре BotForge в отдельных Docker-контейнерах с лимитами CPU/RAM. При возможности включается gVisor (runsc). Выделенные microVM и жёсткий мультитенант — в долгосрочной дорожной карте; текущее разделение по контейнеру уже защищает соседние процессы.",
  },
  {
    q: "Что если бот сломается?",
    a: "В кабинете доступны статус контейнера, логи и ручной перезапуск. После успешной правки в чате контейнер пересобирается автоматически, если бот был запущен. Развитие автоматических циклов «лог → AI-патч → проверка → откат» идёт отдельной веткой разработки.",
  },
  {
    q: "Можно ли забрать исходный код моего бота?",
    a: "Да, на тарифе Бизнес — экспорт всего проекта в виде ZIP с Python-кодом на aiogram 3. Можете поднять у себя.",
  },
  {
    q: "Как принимать платежи через бота?",
    a: "Интеграция с ЮKassa из коробки. AI сам добавит платёжные хендлеры в нужное место бота. Поддерживается оплата картой, СБП, ЮMoney, SberPay.",
  },
  {
    q: "Безопасно ли это? Что с моим токеном бота?",
    a: "Токен хранится зашифрованным (AES-256-GCM). Используется только при деплое контейнера. Сайт защищён через Cloudflare WAF, Turnstile (вместо капчи), CSRF/XSS protection. Регулярные аудиты безопасности.",
  },
  {
    q: "А если я хочу вернуть деньги?",
    a: "Возврат в течение 14 дней с момента оплаты, без вопросов. Напишите на hello@botforge.ru.",
  },
  {
    q: "Я самозанятый/ИП, нужны закрывающие документы?",
    a: "Да, выписываем чеки и акты через ЮKassa. На тарифе Бизнес и выше — счета, акты, договоры для юрлиц.",
  },
];

export function FAQ() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" className="border-b border-border/40 py-20 md:py-28">
      <div className="container mx-auto px-4">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h2 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Частые вопросы
          </h2>
          <p className="mt-4 text-balance text-muted-foreground md:text-lg">
            Не нашли ответ? Напишите на{" "}
            <a className="text-brand-400 hover:underline" href="mailto:hello@botforge.ru">
              hello@botforge.ru
            </a>
            .
          </p>
        </div>

        <div className="mx-auto max-w-3xl divide-y divide-border/60 rounded-2xl border border-border/60 bg-card/40">
          {faqs.map((item, i) => {
            const isOpen = open === i;
            return (
              <div key={i}>
                <button
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-accent/40"
                  aria-expanded={isOpen}
                >
                  <span className="font-medium">{item.q}</span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                      isOpen && "rotate-180 text-foreground"
                    )}
                  />
                </button>
                <motion.div
                  initial={false}
                  animate={{ height: isOpen ? "auto" : 0, opacity: isOpen ? 1 : 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <p className="px-6 pb-5 text-sm text-muted-foreground">{item.a}</p>
                </motion.div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
