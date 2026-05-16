import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/server";
import { DashboardSidebar } from "@/components/dashboard/sidebar";
import { UserMenu } from "@/components/dashboard/user-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { SessionHeartbeat } from "@/components/session-heartbeat";
import { Sparkles } from "lucide-react";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();
  if (!session) redirect("/login");

  return (
    <div className="flex min-h-screen flex-col bg-muted/20">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border/40 bg-background/80 px-4 backdrop-blur md:px-6">
        <div className="flex items-center gap-2 font-semibold">
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-gradient-to-br from-brand-400 to-brand-700 text-white">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            BotForge
          </Link>
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <UserMenu user={session.user} />
        </div>
      </header>

      <div className="flex flex-1">
        <DashboardSidebar />
        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <SessionHeartbeat />
          {children}
        </main>
      </div>
    </div>
  );
}
