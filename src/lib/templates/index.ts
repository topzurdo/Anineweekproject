import type { BotSpec } from "../schemas/bot-spec";

export interface BotTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  emoji: string;
  spec: BotSpec;
}

/**
 * Каталог готовых шаблонов ботов.
 * Эти шаблоны — фундамент библиотеки. AI-генератор тоже может использовать их через RAG.
 *
 * При запуске MVP здесь будет 5-10 production-ready шаблонов.
 */

export const TEMPLATES: BotTemplate[] = [
  {
    id: "faq-simple",
    name: "FAQ-бот",
    category: "faq",
    emoji: "💬",
    description: "Отвечает на частые вопросы клиентов по ключевым словам",
    spec: {
      version: "1.0",
      name: "FAQ-бот",
      description: "Простой бот, отвечающий на типовые вопросы по ключевым словам",
      category: "faq",
      channel: "telegram",
      defaultScene: "main",
      scenes: [
        {
          id: "main",
          name: "Главное меню",
          entryActions: [
            {
              type: "send",
              blocks: [
                {
                  type: "text",
                  text: "Привет! Я отвечу на ваши вопросы. Спросите что-нибудь или выберите из меню.",
                  parseMode: "plain",
                },
                {
                  type: "inline_keyboard",
                  rows: [
                    [
                      { text: "📦 Доставка", callbackData: "faq_delivery" },
                      { text: "💳 Оплата", callbackData: "faq_payment" },
                    ],
                    [{ text: "📞 Контакты", callbackData: "faq_contacts" }],
                  ],
                },
              ],
            },
          ],
          handlers: [
            {
              id: "start",
              trigger: { type: "command", command: "start" },
              actions: [{ type: "goto_scene", sceneId: "main" }],
            },
            {
              id: "faq_delivery",
              trigger: { type: "callback_query", data: "faq_delivery" },
              actions: [
                {
                  type: "send",
                  blocks: [
                    {
                      type: "text",
                      text: "Доставка по городу — 1-2 дня, по России — 3-7 дней.",
                      parseMode: "plain",
                    },
                  ],
                },
              ],
            },
            {
              id: "faq_payment",
              trigger: { type: "callback_query", data: "faq_payment" },
              actions: [
                {
                  type: "send",
                  blocks: [
                    {
                      type: "text",
                      text: "Принимаем карты, СБП, наличные при получении.",
                      parseMode: "plain",
                    },
                  ],
                },
              ],
            },
            {
              id: "faq_contacts",
              trigger: { type: "callback_query", data: "faq_contacts" },
              actions: [
                {
                  type: "send",
                  blocks: [
                    {
                      type: "text",
                      text: "Телефон: +7 (000) 000-00-00\nEmail: hello@example.com",
                      parseMode: "plain",
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
      storage: { kind: "memory", schema: [] },
      integrations: [],
      envVars: [],
    },
  },

  {
    id: "lead-collector",
    name: "Сбор заявок",
    category: "lead_gen",
    emoji: "📥",
    description: "Собирает имя, телефон и запрос клиента, сохраняет в Google Sheets",
    spec: {
      version: "1.0",
      name: "Сбор заявок",
      description: "Собирает имя, телефон, запрос. Сохраняет в Google Sheets.",
      category: "lead_gen",
      channel: "telegram",
      defaultScene: "main",
      scenes: [
        {
          id: "main",
          name: "Приветствие",
          entryActions: [
            {
              type: "send",
              blocks: [
                {
                  type: "text",
                  text: "Привет! Оставьте заявку — менеджер свяжется в течение часа.",
                  parseMode: "plain",
                },
                {
                  type: "inline_keyboard",
                  rows: [[{ text: "Оставить заявку", callbackData: "start_lead" }]],
                },
              ],
            },
          ],
          handlers: [
            {
              id: "start_cmd",
              trigger: { type: "command", command: "start" },
              actions: [{ type: "goto_scene", sceneId: "main" }],
            },
            {
              id: "begin",
              trigger: { type: "callback_query", data: "start_lead" },
              actions: [{ type: "goto_scene", sceneId: "ask_name" }],
            },
          ],
        },
        {
          id: "ask_name",
          name: "Имя",
          entryActions: [{ type: "ask", question: "Как вас зовут?", storeAs: "name", validation: "any" }],
          handlers: [
            {
              id: "got_name",
              trigger: { type: "any_text" },
              actions: [{ type: "goto_scene", sceneId: "ask_phone" }],
            },
          ],
        },
        {
          id: "ask_phone",
          name: "Телефон",
          entryActions: [{ type: "ask", question: "Оставьте телефон", storeAs: "phone", validation: "phone" }],
          handlers: [
            {
              id: "got_phone",
              trigger: { type: "any_text" },
              actions: [{ type: "goto_scene", sceneId: "ask_request" }],
            },
          ],
        },
        {
          id: "ask_request",
          name: "Запрос",
          entryActions: [
            { type: "ask", question: "Что вас интересует?", storeAs: "request", validation: "any" },
          ],
          handlers: [
            {
              id: "got_request",
              trigger: { type: "any_text" },
              actions: [
                {
                  type: "sheets_append",
                  spreadsheetId: "{{GOOGLE_SHEETS_ID}}",
                  sheetName: "Заявки",
                  columns: ["name", "phone", "request"],
                },
                { type: "goto_scene", sceneId: "done" },
              ],
            },
          ],
        },
        {
          id: "done",
          name: "Готово",
          entryActions: [
            {
              type: "send",
              blocks: [
                {
                  type: "text",
                  text: "Спасибо! Менеджер свяжется с вами в ближайшее время.",
                  parseMode: "plain",
                },
              ],
            },
          ],
          handlers: [],
        },
      ],
      storage: { kind: "google_sheets", schema: [] },
      integrations: [
        {
          kind: "google_sheets",
          spreadsheetId: "{{GOOGLE_SHEETS_ID}}",
          serviceAccountRef: "GOOGLE_SHEETS_CREDENTIALS",
        },
      ],
      envVars: [
        { name: "GOOGLE_SHEETS_ID", description: "ID Google-таблицы для заявок", required: true },
        {
          name: "GOOGLE_SHEETS_CREDENTIALS",
          description: "JSON service account для записи в таблицу",
          required: true,
        },
      ],
    },
  },

  {
    id: "ai-assistant",
    name: "AI-ассистент",
    category: "ai_assistant",
    emoji: "🤖",
    description: "Бот отвечает на любые вопросы через GPT с заданным контекстом",
    spec: {
      version: "1.0",
      name: "AI-ассистент",
      description: "Бот-консультант на базе GPT с собственным системным промптом",
      category: "ai_assistant",
      channel: "telegram",
      defaultScene: "main",
      scenes: [
        {
          id: "main",
          name: "Чат с AI",
          entryActions: [
            {
              type: "send",
              blocks: [
                {
                  type: "text",
                  text: "Привет! Я AI-ассистент. Спросите меня что угодно.",
                  parseMode: "plain",
                },
              ],
            },
          ],
          handlers: [
            {
              id: "start_cmd",
              trigger: { type: "command", command: "start" },
              actions: [{ type: "goto_scene", sceneId: "main" }],
            },
            {
              id: "any_question",
              trigger: { type: "any_text" },
              actions: [
                {
                  type: "ai_answer",
                  systemPrompt:
                    "Ты — дружелюбный ассистент компании. Отвечай кратко, по делу, на русском.",
                  useFaqFile: false,
                  temperature: 0.7,
                },
              ],
            },
          ],
        },
      ],
      storage: { kind: "memory", schema: [] },
      integrations: [
        { kind: "openai_chat", apiKeyRef: "OPENAI_API_KEY", model: "gpt-4o-mini" },
      ],
      envVars: [
        { name: "OPENAI_API_KEY", description: "Ключ OpenAI API для ответа AI", required: true },
      ],
    },
  },

  {
    id: "booking-service",
    name: "Запись на услугу",
    category: "booking",
    emoji: "📅",
    description: "Запись на услугу: имя, телефон, выбор услуги и времени",
    spec: {
      version: "1.0",
      name: "Запись на услугу",
      description: "Принимает запись на услуги с выбором времени и сохранением в таблицу",
      category: "booking",
      channel: "telegram",
      defaultScene: "main",
      scenes: [
        {
          id: "main",
          name: "Главное меню",
          entryActions: [
            {
              type: "send",
              blocks: [
                {
                  type: "text",
                  text: "Привет! Запишитесь на удобное время.",
                  parseMode: "plain",
                },
                {
                  type: "inline_keyboard",
                  rows: [[{ text: "Записаться", callbackData: "start_booking" }]],
                },
              ],
            },
          ],
          handlers: [
            {
              id: "start_cmd",
              trigger: { type: "command", command: "start" },
              actions: [{ type: "goto_scene", sceneId: "main" }],
            },
            {
              id: "go_booking",
              trigger: { type: "callback_query", data: "start_booking" },
              actions: [{ type: "goto_scene", sceneId: "choose_service" }],
            },
          ],
        },
        {
          id: "choose_service",
          name: "Услуга",
          entryActions: [
            {
              type: "send",
              blocks: [
                { type: "text", text: "Какая услуга вас интересует?", parseMode: "plain" },
                {
                  type: "reply_keyboard",
                  rows: [["Стрижка", "Маникюр"], ["Окрашивание", "Уход"]],
                  resize: true,
                  oneTime: true,
                },
              ],
            },
          ],
          handlers: [
            {
              id: "got_service",
              trigger: { type: "any_text" },
              actions: [
                { type: "save_to_storage", key: "service", valueFrom: "last_message" },
                { type: "goto_scene", sceneId: "choose_time" },
              ],
            },
          ],
        },
        {
          id: "choose_time",
          name: "Время",
          entryActions: [
            { type: "ask", question: "На какое время? (например, 15 мая, 14:00)", storeAs: "time", validation: "any" },
          ],
          handlers: [
            {
              id: "got_time",
              trigger: { type: "any_text" },
              actions: [{ type: "goto_scene", sceneId: "contact" }],
            },
          ],
        },
        {
          id: "contact",
          name: "Имя и телефон",
          entryActions: [
            { type: "ask", question: "Как вас зовут?", storeAs: "name", validation: "any" },
          ],
          handlers: [
            {
              id: "got_name",
              trigger: { type: "any_text" },
              actions: [{ type: "goto_scene", sceneId: "phone" }],
            },
          ],
        },
        {
          id: "phone",
          name: "Телефон",
          entryActions: [
            { type: "ask", question: "Оставьте телефон", storeAs: "phone", validation: "phone" },
          ],
          handlers: [
            {
              id: "got_phone",
              trigger: { type: "any_text" },
              actions: [
                {
                  type: "sheets_append",
                  spreadsheetId: "{{GOOGLE_SHEETS_ID}}",
                  sheetName: "Запись",
                  columns: ["name", "phone", "service", "time"],
                },
                { type: "goto_scene", sceneId: "done" },
              ],
            },
          ],
        },
        {
          id: "done",
          name: "Готово",
          entryActions: [
            {
              type: "send",
              blocks: [
                {
                  type: "text",
                  text: "Спасибо! Запись принята, мы свяжемся для подтверждения.",
                  parseMode: "plain",
                },
              ],
            },
          ],
          handlers: [],
        },
      ],
      storage: { kind: "google_sheets", schema: [] },
      integrations: [
        {
          kind: "google_sheets",
          spreadsheetId: "{{GOOGLE_SHEETS_ID}}",
          serviceAccountRef: "GOOGLE_SHEETS_CREDENTIALS",
        },
      ],
      envVars: [
        { name: "GOOGLE_SHEETS_ID", description: "ID таблицы для записей", required: true },
        { name: "GOOGLE_SHEETS_CREDENTIALS", description: "Service Account JSON", required: true },
      ],
    },
  },

  {
    id: "echo",
    name: "Echo-бот",
    category: "custom",
    emoji: "🔁",
    description: "Минимальный бот — повторяет любое сообщение. Для тестов и обучения.",
    spec: {
      version: "1.0",
      name: "Echo-бот",
      description: "Повторяет любое сообщение пользователя",
      category: "custom",
      channel: "telegram",
      defaultScene: "main",
      scenes: [
        {
          id: "main",
          name: "Echo",
          entryActions: [
            {
              type: "send",
              blocks: [
                {
                  type: "text",
                  text: "Привет! Я повторяю всё, что ты напишешь.",
                  parseMode: "plain",
                },
              ],
            },
          ],
          handlers: [
            {
              id: "start_cmd",
              trigger: { type: "command", command: "start" },
              actions: [{ type: "goto_scene", sceneId: "main" }],
            },
            {
              id: "echo_any",
              trigger: { type: "any_text" },
              actions: [
                {
                  type: "send",
                  blocks: [{ type: "text", text: "Ты написал что-то 👇", parseMode: "plain" }],
                },
              ],
            },
          ],
        },
      ],
      storage: { kind: "memory", schema: [] },
      integrations: [],
      envVars: [],
    },
  },
];

export function getTemplate(id: string): BotTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

export function getTemplatesByCategory(category: string): BotTemplate[] {
  return TEMPLATES.filter((t) => t.category === category);
}
