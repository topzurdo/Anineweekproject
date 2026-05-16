import type { Plan } from "../db/schema";

export interface PlanConfig {
  id: Plan;
  name: string;
  priceRub: number;
  description: string;
  badge?: string;
  highlight?: boolean;
  features: string[];
  limits: {
    maxBots: number;
    monthlyMessages: number;
    aiGenerationsPerDay: number;
    fileStorageMb: number;
    integrations: "basic" | "all" | "all+api";
    git: boolean;
    exportCode: boolean;
    prioritySupport: boolean;
  };
}

export const PLANS: Record<Plan, PlanConfig> = {
  free: {
    id: "free",
    name: "Free",
    priceRub: 0,
    description: "Попробовать продукт без оплаты",
    features: [
      "1 бот в Telegram",
      "100 сообщений в месяц",
      "3 базовых шаблона",
      "Медиа из коробки (фото, видео, кружки)",
      "Деплой за 60 секунд",
      "Community-поддержка",
    ],
    limits: {
      maxBots: 1,
      monthlyMessages: 100,
      aiGenerationsPerDay: 3,
      fileStorageMb: 50,
      integrations: "basic",
      git: false,
      exportCode: false,
      prioritySupport: false,
    },
  },
  start: {
    id: "start",
    name: "Старт",
    priceRub: 499,
    description: "Для самозанятых и микро-бизнеса",
    badge: "Популярный",
    highlight: true,
    features: [
      "3 бота",
      "5 000 сообщений в месяц",
      "Все шаблоны",
      "ЮKassa, Google Sheets, HTTP webhook",
      "Авторестарт после сбоев и правок контейнером",
      "Email-поддержка",
    ],
    limits: {
      maxBots: 3,
      monthlyMessages: 5_000,
      aiGenerationsPerDay: 30,
      fileStorageMb: 500,
      integrations: "all",
      git: false,
      exportCode: false,
      prioritySupport: false,
    },
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceRub: 1_490,
    description: "Для малого бизнеса и экспертов",
    features: [
      "10 ботов",
      "30 000 сообщений в месяц",
      "RAG: ответ по PDF/DOCX",
      "AI-handlers (бот сам отвечает через GPT)",
      "История сборок проекта и чат-патчи для доработок",
      "Приоритет в очереди генерации",
      "Чат-поддержка",
    ],
    limits: {
      maxBots: 10,
      monthlyMessages: 30_000,
      aiGenerationsPerDay: 100,
      fileStorageMb: 5_000,
      integrations: "all",
      git: false,
      exportCode: false,
      prioritySupport: true,
    },
  },
  business: {
    id: "business",
    name: "Бизнес",
    priceRub: 4_990,
    description: "Для инфобиза и агентств",
    features: [
      "30 ботов",
      "100 000 сообщений в месяц",
      "Экспорт исходного кода",
      "API-доступ для интеграций",
      "Белый домен webhook",
      "SLA 99.5% uptime",
      "Личный менеджер",
    ],
    limits: {
      maxBots: 30,
      monthlyMessages: 100_000,
      aiGenerationsPerDay: 500,
      fileStorageMb: 50_000,
      integrations: "all+api",
      git: false,
      exportCode: true,
      prioritySupport: true,
    },
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    priceRub: 0,
    description: "Договорная — для крупных команд",
    features: [
      "Безлимитные боты и сообщения",
      "On-premise или приватное облако",
      "SOC 2 / GDPR процессы",
      "SLA 99.9% с компенсациями",
      "Кастомные интеграции",
      "Выделенный менеджер успеха",
    ],
    limits: {
      maxBots: 999_999,
      monthlyMessages: 999_999_999,
      aiGenerationsPerDay: 999_999,
      fileStorageMb: 999_999_999,
      integrations: "all+api",
      git: false,
      exportCode: true,
      prioritySupport: true,
    },
  },
};

export const PLAN_ORDER: Plan[] = ["free", "start", "pro", "business", "enterprise"];

export function getPlan(plan: Plan): PlanConfig {
  return PLANS[plan];
}

export function canAddBot(plan: Plan, currentBotsCount: number): boolean {
  return currentBotsCount < PLANS[plan].limits.maxBots;
}

export function isPlanUpgrade(from: Plan, to: Plan): boolean {
  return PLAN_ORDER.indexOf(to) > PLAN_ORDER.indexOf(from);
}
