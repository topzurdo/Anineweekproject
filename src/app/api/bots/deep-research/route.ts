import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/server";
import { env } from "@/lib/env";

/**
 * Зарезервировано: фоновые Deep Research interactions (polling / BullMQ).
 * Сейчас продуктовый поток — синхронный `runBotCodegenAgent` с google_search.
 */
export async function POST() {
  if (!env.featureDeepResearchEnabled) {
    return NextResponse.json({ error: "Не найдено", code: "DISABLED" }, { status: 404 });
  }

  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Не авторизован" }, { status: 401 });
  }
  return NextResponse.json(
    {
      error: "Deep Research пока недоступен. Используйте обычное создание бота — в нём уже включён Google Search.",
      code: "NOT_IMPLEMENTED",
    },
    { status: 501 }
  );
}
