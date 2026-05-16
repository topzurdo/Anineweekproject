"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TurnstileField, isTurnstileConfigured } from "@/components/auth/turnstile-field";
import { authClient } from "@/lib/auth/client";
import { turnstileFetchHeaders } from "@/lib/auth/captcha-headers";
import { toast } from "sonner";
import { Loader2, Mail } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isTurnstileConfigured() && !turnstileToken.trim()) {
      toast.error("Пройдите проверку Turnstile");
      return;
    }
    setLoading(true);
    try {
      const captchaHeaders = turnstileFetchHeaders(turnstileToken);
      const { error } = await authClient.signIn.email({
        email,
        password,
        ...(captchaHeaders ? { fetchOptions: { headers: captchaHeaders } } : {}),
      });
      if (error) {
        toast.error(error.message ?? "Ошибка входа");
        return;
      }
      toast.success("Добро пожаловать!");
      router.push("/dashboard");
    } catch (err) {
      toast.error("Не удалось войти");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function googleSignIn() {
    setLoading(true);
    try {
      await authClient.signIn.social({ provider: "google", callbackURL: "/dashboard" });
    } catch (err) {
      toast.error("Google вход недоступен");
      console.error(err);
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md border-border/60 bg-card/80 backdrop-blur">
      <CardHeader className="space-y-2">
        <CardTitle className="text-2xl">Войти в BotForge</CardTitle>
        <CardDescription>Создавайте Telegram-ботов с AI за минуты</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={onSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Пароль</Label>
            <Input
              id="password"
              type="password"
              required
              minLength={1}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {isTurnstileConfigured() ? (
            <TurnstileField
              onToken={setTurnstileToken}
              className="flex min-h-[65px] justify-center"
            />
          ) : null}
          <Button type="submit" variant="brand" className="w-full" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
            Войти
          </Button>
        </form>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-border" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-card px-2 text-muted-foreground">или</span>
          </div>
        </div>

        <Button variant="outline" type="button" onClick={googleSignIn} className="w-full" disabled={loading}>
          Войти через Google
        </Button>

        <p className="pt-2 text-center text-sm text-muted-foreground">
          Нет аккаунта?{" "}
          <Link href="/signup" className="text-brand-400 underline-offset-4 hover:underline">
            Зарегистрироваться
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
