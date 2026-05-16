import Link from "next/link";
import { Sparkles } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/40 bg-background">
      <div className="container mx-auto py-12">
        <div className="grid gap-10 md:grid-cols-4">
          <div>
            <Link href="/" className="flex items-center gap-2 font-bold">
              <span className="grid h-7 w-7 place-items-center rounded-md bg-gradient-to-br from-brand-400 to-brand-700 text-white">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <span>BotForge</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm text-muted-foreground">
              AI-конструктор production-ready ботов для Telegram, MAX, VK и Discord.
            </p>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-semibold">Продукт</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link className="hover:text-foreground" href="/#features">Возможности</Link></li>
              <li><Link className="hover:text-foreground" href="/#templates">Шаблоны</Link></li>
              <li><Link className="hover:text-foreground" href="/pricing">Цены</Link></li>
              <li><Link className="hover:text-foreground" href="/#faq">FAQ</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-semibold">Документы</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link className="hover:text-foreground" href="/legal/terms">Условия использования</Link></li>
              <li><Link className="hover:text-foreground" href="/legal/privacy">Политика конфиденциальности</Link></li>
              <li><Link className="hover:text-foreground" href="/legal/offer">Публичная оферта</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-semibold">Контакты</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><a className="hover:text-foreground" href="mailto:hello@botforge.ru">hello@botforge.ru</a></li>
              <li><a className="hover:text-foreground" href="https://t.me/botforge_ru" target="_blank" rel="noreferrer">Telegram</a></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-border/40 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} BotForge. Все права защищены.</p>
          <p>Сделано в РФ. Самозанятый.</p>
        </div>
      </div>
    </footer>
  );
}
