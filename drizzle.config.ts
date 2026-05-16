import { defineConfig } from "drizzle-kit";
import { resolveDatabaseUrlForClient } from "./src/lib/db/connection-url";

const fallbackUrl = "postgresql://postgres:postgres@127.0.0.1:5433/botforge";

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: resolveDatabaseUrlForClient(process.env.DATABASE_URL ?? fallbackUrl),
  },
  verbose: true,
  strict: true,
});
