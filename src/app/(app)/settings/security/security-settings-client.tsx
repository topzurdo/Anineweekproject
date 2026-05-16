"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth/client";
import { toast } from "sonner";
import { Loader2, Shield } from "lucide-react";

type Props = {
  twoFactorEnabled: boolean;
};

export function SecuritySettingsClient({ twoFactorEnabled: initial2fa }: Props) {
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(initial2fa);
  const [passwordEnable, setPasswordEnable] = useState("");
  const [passwordDisable, setPasswordDisable] = useState("");
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [loading, setLoading] = useState(false);

  async function enable() {
    if (!passwordEnable.trim()) {
      toast.error("Введите пароль");
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await authClient.twoFactor.enable({ password: passwordEnable });
      if (error) {
        toast.error(error.message ?? "Не удалось начать настройку 2FA");
        return;
      }
      setTotpUri(data?.totpURI ?? null);
      setBackupCodes(data?.backupCodes ?? null);
      setPasswordEnable("");
      toast.success("Добавьте ключ в приложение и подтвердите кодом");
    } catch (e) {
      toast.error("Ошибка");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function confirmTotp() {
    const trimmed = verifyCode.replace(/\s/g, "");
    if (trimmed.length < 6) {
      toast.error("Введите 6-значный код");
      return;
    }
    setLoading(true);
    try {
      const { error } = await authClient.twoFactor.verifyTotp({ code: trimmed });
      if (error) {
        toast.error(error.message ?? "Неверный код");
        return;
      }
      setTwoFactorEnabled(true);
      setTotpUri(null);
      setBackupCodes(null);
      setVerifyCode("");
      toast.success("Двухфакторная аутентификация включена");
    } catch (e) {
      toast.error("Ошибка");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function disable() {
    if (!passwordDisable.trim()) {
      toast.error("Введите пароль");
      return;
    }
    setLoading(true);
    try {
      const { error } = await authClient.twoFactor.disable({ password: passwordDisable });
      if (error) {
        toast.error(error.message ?? "Не удалось отключить 2FA");
        return;
      }
      setTwoFactorEnabled(false);
      setPasswordDisable("");
      toast.success("2FA отключена");
    } catch (e) {
      toast.error("Ошибка");
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Shield className="h-5 w-5" />
        <p className="text-sm">
          TOTP (Google Authenticator, 1Password, Aegis и др.). Резервные коды показываются один раз при включении —
          сохраните их в менеджере паролей.
        </p>
      </div>

      {twoFactorEnabled ? (
        <div className="space-y-3 rounded-md border border-border/60 p-4">
          <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">2FA включена</p>
          <div className="space-y-1.5">
            <Label htmlFor="pw-off">Пароль для отключения</Label>
            <Input
              id="pw-off"
              type="password"
              autoComplete="current-password"
              value={passwordDisable}
              onChange={(e) => setPasswordDisable(e.target.value)}
            />
          </div>
          <Button type="button" variant="destructive" disabled={loading} onClick={() => void disable()}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Отключить 2FA
          </Button>
        </div>
      ) : (
        <div className="space-y-4 rounded-md border border-border/60 p-4">
          {!totpUri ? (
            <>
              <p className="text-sm text-muted-foreground">
                Введите пароль и нажмите «Начать» — вы получите URI для приложения и резервные коды.
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="pw-on">Текущий пароль</Label>
                <Input
                  id="pw-on"
                  type="password"
                  autoComplete="current-password"
                  value={passwordEnable}
                  onChange={(e) => setPasswordEnable(e.target.value)}
                />
              </div>
              <Button type="button" variant="brand" disabled={loading} onClick={() => void enable()}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Начать настройку 2FA
              </Button>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <Label>Ключ для приложения (otpauth URI)</Label>
                <pre className="max-h-32 overflow-auto rounded bg-muted/50 p-2 text-xs break-all">{totpUri}</pre>
              </div>
              {backupCodes && backupCodes.length > 0 ? (
                <div className="space-y-2">
                  <Label>Резервные коды (один раз)</Label>
                  <ul className="grid grid-cols-2 gap-1 font-mono text-xs">
                    {backupCodes.map((c) => (
                      <li key={c} className="rounded bg-muted/50 px-2 py-1">
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="space-y-1.5">
                <Label htmlFor="verify">Код из приложения</Label>
                <Input
                  id="verify"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  maxLength={12}
                />
              </div>
              <Button type="button" variant="brand" disabled={loading} onClick={() => void confirmTotp()}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Подтвердить и включить
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
