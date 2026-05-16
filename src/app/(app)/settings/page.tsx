import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { requireSession } from "@/lib/auth/server";
import Link from "next/link";

export default async function SettingsPage() {
  const session = await requireSession();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Настройки</h1>
        <p className="text-sm text-muted-foreground">Аккаунт, организация, биллинг</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Профиль</CardTitle>
          <CardDescription>Имя и email вашего аккаунта</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex justify-between gap-3 rounded-md border border-border/60 p-3">
            <div>
              <p className="text-xs text-muted-foreground">Имя</p>
              <p className="font-medium">{session.user.name}</p>
            </div>
          </div>
          <div className="flex justify-between gap-3 rounded-md border border-border/60 p-3">
            <div>
              <p className="text-xs text-muted-foreground">Email</p>
              <p className="font-medium">{session.user.email}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Биллинг и тариф</CardTitle>
          <CardDescription>Управление подпиской и платежами</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="brand" asChild>
            <Link href="/settings/billing">Перейти в биллинг</Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Безопасность</CardTitle>
          <CardDescription>2FA и требования к паролю</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" asChild>
            <Link href="/settings/security">Настройки безопасности</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
