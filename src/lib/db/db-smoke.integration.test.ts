import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

const runDb = process.env.RUN_DB_INTEGRATION === "1" || process.env.CI === "true";

describe.skipIf(!runDb)("database integration", () => {
  it("select 1", async () => {
    const r = await db.execute(sql`select 1 as ok`);
    expect(r).toBeDefined();
  });
});
