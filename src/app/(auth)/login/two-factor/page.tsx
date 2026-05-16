"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { authClient } from "@/lib/auth/client";
import { toast } from "sonner";
import { Loader2, ShieldCheck } from "lucide-react";

export default function TwoFactorLoginPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [backupCode, setBackupCode] = useState("");
  const [mode, setMode] = useState<"totp" | "backup">("totp");
  const [loading, setLoading] = useState(false);

  async function onSubmitTotp(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = code.replace(/\s/g, "");
    if (trimmed.length < 6) {
      toast.error("Введите код из приложения-аутентификатора");
      return;
    }
    setLoading(true);
    try {
      const { error } = await authClient.twoFactor.verifyTotp({ code: trimmed });
      if (error) {
        toast.error(error.message ?? "Неверный код");
        return;
      }
      toast.success("Вход выполнен");
      router.push("/dashboard");
    } catch (err) {
      toast.error("Не удалось подтвердить вход");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function onSubmitBackup(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = backupCode.replace(/\s/g, "");
    if (trimmed.length < 8) {
      toast.error("Введите резервный код");
      return;
    }
    setLoading(true);
    try {
      const { error } = await authClient.twoFactor.verifyBackupCode({ code: trimmed });
      if (error) {
        toast.error(error.message ?? "Неверный код");
        return;
      }
      toast.success("Вход выполнен");
      router.push("/dashboard");
    } catch (err) {
      toast.error("Не удалось подтвердить вход");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md border-border/60 bg-card/80 backdrop-blur">
      <CardHeader className="space-y-2">
        <CardTitle className="flex items-center gap-2 text-2xl">
          <ShieldCheck className="h-7 w-7 text-brand-400" />
          Двухфакторный вход
        </CardTitle>
        <CardDescription>Подтвердите личность кодом из приложения или резервным кодом.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2 text-sm">
          <button
            type="button"
            className={`rounded-md px-3 py-1.5 ${mode === "totp" ? "bg-brand-500/20 text-foreground" : "text-muted-foreground hover:bg-muted/50"}`}
            onClick={() => setMode("totp")}
          >
            Приложение (TOTP)
          </button>
          <button
            type="button"
            className={`rounded-md px-3 py-1.5 ${mode === "backup" ? "bg-brand-500/20 text-foreground" : "text-muted-foreground hover:bg-muted/50"}`}
            onClick={() => setMode("backup")}
          >
            Резервный код
          </button>
        </div>

        {mode === "totp" ? (
          <form onSubmit={onSubmitTotp} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="totp">Код из приложения</Label>
              <Input
                id="totp"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={12}
              />
            </div>
            <Button type="submit" variant="brand" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Продолжить
            </Button>
          </form>
        ) : (
          <form onSubmit={onSubmitBackup} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="backup">Резервный код</Label>
              <Input
                id="backup"
                autoComplete="off"
                placeholder="XXXXX-XXXXX"
                value={backupCode}
                onChange={(e) => setBackupCode(e.target.value)}
              />
            </div>
            <Button type="submit" variant="brand" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Продолжить
            </Button>
          </form>
        )}

        <p className="text-center text-sm text-muted-foreground">
          <Link href="/login" className="text-brand-400 underline-offset-4 hover:underline">
            Назад к входу
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
