import type { Metadata } from "next";
import { IBM_Plex_Sans, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/toaster";
import "./globals.css";

const sans = IBM_Plex_Sans({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin", "cyrillic"],
  variable: "--font-mono",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "BotForge — AI-конструктор Telegram-ботов нового поколения",
    template: "%s | BotForge",
  },
  description:
    "Опишите задачу — получите aiogram-проект с проверкой в sandbox, интеграциями и платежами. Изоляция через Docker на бота, чат-патчи из кабинета и автоматический перезапуск там, где это настроено.",
  keywords: [
    "конструктор телеграм ботов",
    "ai генератор ботов",
    "telegram bot builder",
    "сделать бота с ии",
    "no-code telegram bot",
    "чат-бот для бизнеса",
    "автоматизация в telegram",
  ],
  authors: [{ name: "BotForge" }],
  creator: "BotForge",
  publisher: "BotForge",
  openGraph: {
    type: "website",
    locale: "ru_RU",
    url: siteUrl,
    siteName: "BotForge",
    title: "BotForge — AI-конструктор Telegram-ботов нового поколения",
    description:
      "Aiogram-проект за минуты: sandbox-проверка, Docker на бота, платежи ЮKassa и чат-патчи.",
  },
  twitter: {
    card: "summary_large_image",
    title: "BotForge — AI-конструктор Telegram-ботов",
    description:
      "Production-ready Telegram-боты за 60 секунд. Без блок-схем. Без боли.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  alternates: {
    canonical: "/",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="ru"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${sans.variable} ${mono.variable}`}
    >
      <body className="min-h-screen font-sans antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          storageKey="botforge-theme"
          disableTransitionOnChange
        >
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
