import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BotForge — AI-конструктор Telegram-ботов",
    short_name: "BotForge",
    description: "AI-конструктор production-ready Telegram-ботов",
    start_url: "/",
    display: "standalone",
    background_color: "#0a0a0a",
    theme_color: "#2186f2",
    icons: [
      /** Совпадает с `src/app/icon.tsx` (маршрут `/icon`), не статический `/icon.png`. */
      { src: "/icon", sizes: "32x32", type: "image/png" },
    ],
  };
}
