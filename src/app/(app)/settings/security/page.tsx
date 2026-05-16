import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireSession } from "@/lib/auth/server";
import { SecuritySettingsClient } from "./security-settings-client";

export default async function SecuritySettingsPage() {
  const session = await requireSession();
  const twoFactorEnabled = Boolean((session.user as { twoFactorEnabled?: boolean }).twoFactorEnabled);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Безопасность</h1>
        <p className="text-sm text-muted-foreground">Двухфакторная аутентификация и рекомендации по паролю</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Двухфакторная аутентификация (2FA)</CardTitle>
          <CardDescription>Дополнительный код при входе по паролю</CardDescription>
        </CardHeader>
        <CardContent>
          <SecuritySettingsClient twoFactorEnabled={twoFactorEnabled} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Пароль</CardTitle>
          <CardDescription>Требования при регистрации и смене пароля</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <ul className="list-inside list-disc space-y-1">
            <li>Минимум 12 символов, заглавные и строчные буквы, цифра, спецсимвол</li>
            <li>Проверка по базе скомпрометированных паролей (Have I Been Pwned)</li>
            <li>Вход и регистрация с защитой от ботов при настроенном Turnstile</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
