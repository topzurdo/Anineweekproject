"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TurnstileField, isTurnstileConfigured } from "@/components/auth/turnstile-field";
import { authClient } from "@/lib/auth/client";
import { turnstileFetchHeaders } from "@/lib/auth/captcha-headers";
import { getPasswordPolicyError } from "@/lib/auth/password-policy";
import { toast } from "sonner";
import { Loader2, Sparkles } from "lucide-react";

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  );
}

function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const initialTemplate = params.get("template");
  const initialPlan = params.get("plan");

  const [name, setName] = useState("");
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
    const policyErr = getPasswordPolicyError(password, email);
    if (policyErr) {
      toast.error(policyErr);
      return;
    }
    setLoading(true);
    try {
      const captchaHeaders = turnstileFetchHeaders(turnstileToken);
      const { error } = await authClient.signUp.email({
        email,
        password,
        name,
        ...(captchaHeaders ? { fetchOptions: { headers: captchaHeaders } } : {}),
      });
      if (error) {
        toast.error(error.message ?? "Ошибка регистрации");
        return;
      }
      toast.success("Аккаунт создан!");
      let redirect = "/dashboard";
      if (initialTemplate) redirect = `/bots/new?template=${encodeURIComponent(initialTemplate)}`;
      if (initialPlan) redirect = `/settings/billing?plan=${encodeURIComponent(initialPlan)}`;
      router.push(redirect);
    } catch (err) {
      toast.error("Не удалось зарегистрироваться");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function googleSignUp() {
    setLoading(true);
    try {
      await authClient.signIn.social({ provider: "google", callbackURL: "/dashboard" });
    } catch (err) {
      toast.error("Google регистрация недоступна");
      console.error(err);
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md border-border/60 bg-card/80 backdrop-blur">
      <CardHeader className="space-y-2">
        <CardTitle className="text-2xl">
          Создать аккаунт <Sparkles className="ml-1 inline h-5 w-5 text-brand-400" />
        </CardTitle>
        <CardDescription>Бесплатно, без карты. Первый бот за 60 секунд.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={onSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="name">Имя</Label>
            <Input
              id="name"
              required
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Иван"
            />
          </div>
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
              minLength={12}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Минимум 12 символов, верхний и нижний регистр, цифра и спецсимвол. Не должен совпадать с утечками (Have
              I Been Pwned).
            </p>
          </div>
          {isTurnstileConfigured() ? (
            <TurnstileField
              onToken={setTurnstileToken}
              className="flex min-h-[65px] justify-center"
            />
          ) : null}
          <Button type="submit" variant="brand" className="w-full" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Создать аккаунт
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

        <Button variant="outline" type="button" onClick={googleSignUp} className="w-full" disabled={loading}>
          Продолжить с Google
        </Button>

        <p className="pt-2 text-center text-xs text-muted-foreground">
          Регистрируясь, вы соглашаетесь с{" "}
          <Link href="/legal/terms" className="underline">
            условиями
          </Link>{" "}
          и{" "}
          <Link href="/legal/privacy" className="underline">
            политикой конфиденциальности
          </Link>
          .
        </p>

        <p className="pt-1 text-center text-sm text-muted-foreground">
          Уже есть аккаунт?{" "}
          <Link href="/login" className="text-brand-400 underline-offset-4 hover:underline">
            Войти
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
