import Link from "next/link";
import { Sparkles } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-grid-light bg-[size:30px_30px] opacity-30 dark:bg-grid-dark" />
      <div className="pointer-events-none absolute left-1/2 top-0 -z-10 h-[500px] w-[1000px] -translate-x-1/2 rounded-full bg-gradient-radial from-brand-500/20 to-transparent blur-3xl" />
      <header className="container mx-auto flex h-16 items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2 font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-glow">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="tracking-tight">BotForge</span>
        </Link>
        <ThemeToggle />
      </header>
      <main className="container mx-auto flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
        {children}
      </main>
    </div>
  );
}
