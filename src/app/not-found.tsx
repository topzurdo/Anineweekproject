import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-5xl font-bold tracking-tight">404</h1>
      <p className="text-muted-foreground">Страница не найдена.</p>
      <Button variant="brand" asChild>
        <Link href="/">
          <Home className="h-4 w-4" />
          На главную
        </Link>
      </Button>
    </div>
  );
}
