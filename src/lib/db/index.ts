import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { resolveDatabaseUrlForClient } from "./connection-url";
import { env } from "../env";

const globalForDb = globalThis as unknown as {
  pool?: Pool;
};

const databaseUrl = resolveDatabaseUrlForClient(env.DATABASE_URL);

const pool =
  globalForDb.pool ??
  new Pool({
    connectionString: databaseUrl,
    max: env.NODE_ENV === "production" ? 10 : 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 15_000,
  });

if (env.NODE_ENV !== "production") {
  globalForDb.pool = pool;
}

export const db = drizzle(pool, { schema });
export { schema };
export type DB = typeof db;
