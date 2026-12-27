// Drizzle Kit config — PostgreSQL (the live/production dialect).
//
//   npx drizzle-kit generate --config=drizzle.config.pg.ts   # write SQL migrations
//   npm run db:migrate                                       # apply them (scripts/db-migrate.ts)
//
// The legacy SQLite config (drizzle.config.json → ./drizzle) is intentionally
// kept side by side: its migrations stay in the repo for the one-off import
// and for rollback, and nothing here deletes or rewrites them.
import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.pg.ts",
  out: "./drizzle-pg",
  strict: true,
  verbose: true,
  dbCredentials: {
    // Only read by `push`/`migrate`/`studio`; `generate` works offline.
    url: process.env.DATABASE_URL ?? "",
  },
});
