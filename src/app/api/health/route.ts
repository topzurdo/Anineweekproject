import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

export const runtime = "nodejs";
/** Провайдер метрик/ LB дергают без статической оптимизации. */
export const dynamic = "force-dynamic";

export const GET = async (req: Request) => {
  const url = new URL(req.url);

  /** Liveness — только то, что процесс жив (без подключений вне процесса). */
  const liveOnly = url.searchParams.get("live") === "1";

  const base = {
    ok: true,
    service: "botforge",
    ts: new Date().toISOString(),
  };

  if (liveOnly || url.searchParams.get("ready") !== "1") {
    return NextResponse.json({ ...base, live: true }, { headers: { "cache-control": "no-store" } });
  }

  try {
    await db.execute(sql`select 1 as ok`);
    return NextResponse.json({ ...base, ready: true, database: true }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        service: "botforge",
        ready: false,
        database: false,
        ts: new Date().toISOString(),
      },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }
};
