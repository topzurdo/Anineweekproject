"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Play, RotateCw, Settings, Square, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type DialogPurpose = "start" | "restart" | "settings" | null;

export function BotRuntimeControls({
  botId,
  status,
  hasStoredToken,
}: {
  botId: string;
  status: string;
  hasStoredToken: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [purpose, setPurpose] = useState<DialogPurpose>(null);
  const [token, setToken] = useState("");

  const openDialog = (p: Exclude<DialogPurpose, null>) => {
    setPurpose(p);
    setToken("");
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setPurpose(null);
    setToken("");
  };

  async function postLifecycle(body: object) {
    const res = await fetch(`/api/bots/${botId}/lifecycle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = typeof data.error === "string" ? data.error : "Запрос не выполнен";
      const log = typeof data.deployLog === "string" ? data.deployLog : "";
      const full = log ? `${msg}\n\n${log.slice(0, 2000)}` : msg;
      throw new Error(full);
    }
    return data;
  }

  const handleDelete = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/bots/${botId}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = typeof data.error === "string" ? data.error : "Не удалось удалить";
        throw new Error(msg);
      }
      toast.success("Бот удалён");
      setDeleteOpen(false);
      router.push("/bots");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Ошибка удаления");
    } finally {
      setLoading(false);
    }
  };

  const handleStop = async () => {
    setLoading(true);
    try {
      await postLifecycle({ action: "stop" });
      toast.success("Бот остановлен");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Не удалось остановить");
    } finally {
      setLoading(false);
    }
  };

  const submitDialog = async () => {
    if (!purpose) return;
    const trimmed = token.trim();

    if (purpose === "settings") {
      if (!trimmed) {
        toast.error("Введите новый токен от @BotFather");
        return;
      }
      setLoading(true);
      try {
        const data = await postLifecycle({ action: "update_token", token: trimmed });
        if (typeof data === "object" && data !== null && (data as { mode?: string }).mode === "token_updated_redeployed") {
          toast.success("Токен обновлён, контейнер перезапущен с новым токеном");
        } else if (
          typeof data === "object" &&
          data !== null &&
          (data as { redeploySkipped?: boolean }).redeploySkipped &&
          typeof (data as { message?: string }).message === "string"
        ) {
          toast.message("Токен сохранён", { description: (data as { message: string }).message });
        } else {
          toast.success("Токен сохранён");
        }
        closeDialog();
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Не удалось сохранить");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (purpose === "start") {
      if (!trimmed) {
        toast.error("Введите токен бота");
        return;
      }
      setLoading(true);
      try {
        await postLifecycle({ action: "start", token: trimmed });
        toast.success("Бот запущен");
        closeDialog();
        router.refresh();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Не удалось запустить");
      } finally {
        setLoading(false);
      }
      return;
    }

    // restart
    if (!trimmed && !hasStoredToken) {
      toast.error("Сохранённого токена нет — введите токен");
      return;
    }
    setLoading(true);
    try {
      await postLifecycle(
        trimmed ? { action: "restart", token: trimmed } : { action: "restart" }
      );
      toast.success("Бот перезапущен");
      closeDialog();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Не удалось перезапустить");
    } finally {
      setLoading(false);
    }
  };

  const dialogTitle =
    purpose === "start"
      ? "Запуск бота"
      : purpose === "restart"
        ? "Перезапуск бота"
        : purpose === "settings"
          ? "Настройки"
          : "";

  const dialogDescription =
    purpose === "start"
      ? "Вставьте токен из Telegram @BotFather (формат 123456:ABC...). Он шифруется и хранится на сервере."
      : purpose === "restart"
        ? hasStoredToken
          ? "Оставьте поле пустым, чтобы использовать сохранённый токен, или вставьте новый."
          : "Введите токен бота для перезапуска."
        : purpose === "settings"
          ? "Обновите токен из @BotFather. Если бот уже запущен, он будет автоматически перезапущен с новым токеном (Docker)."
          : "";

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {status === "running" ? (
          <Button variant="outline" size="sm" disabled={loading} onClick={handleStop}>
            <Square className="h-4 w-4" />
            Остановить
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled={loading} onClick={() => openDialog("start")}>
            <Play className="h-4 w-4" />
            Запустить
          </Button>
        )}
        <Button variant="outline" size="sm" disabled={loading} onClick={() => openDialog("restart")}>
          <RotateCw className="h-4 w-4" />
          Перезапустить
        </Button>
        <Button variant="outline" size="sm" disabled={loading} onClick={() => openDialog("settings")}>
          <Settings className="h-4 w-4" />
          Настройки
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          disabled={loading}
          onClick={() => setDeleteOpen(true)}
        >
          <Trash2 className="h-4 w-4" />
          Удалить
        </Button>
      </div>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Удалить бота?</DialogTitle>
            <DialogDescription>
              Запись, код и история деплоев будут удалены безвозвратно. Контейнер Docker, если был запущен, будет остановлен.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={() => setDeleteOpen(false)} disabled={loading}>
              Отмена
            </Button>
            <Button type="button" variant="destructive" onClick={handleDelete} disabled={loading}>
              Удалить навсегда
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
            <DialogDescription>{dialogDescription}</DialogDescription>
          </DialogHeader>
          {purpose === "settings" || purpose === "start" || purpose === "restart" ? (
            <div className="grid gap-2 py-2">
              <Label htmlFor="bot-token">Токен бота</Label>
              <Input
                id="bot-token"
                type="password"
                autoComplete="off"
                placeholder={
                  purpose === "restart" && hasStoredToken ? "Пусто = сохранённый токен" : "123456789:AAH..."
                }
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
            </div>
          ) : null}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={closeDialog} disabled={loading}>
              Отмена
            </Button>
            <Button type="button" onClick={submitDialog} disabled={loading}>
              {purpose === "settings" ? "Сохранить" : purpose === "start" ? "Запустить" : "Перезапустить"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
