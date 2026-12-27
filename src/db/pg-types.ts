// Shared type for "a Drizzle PostgreSQL database over the CodeNova schema".
//
// Both concrete drivers used in this repo produce a compatible query builder:
//   - drizzle-orm/node-postgres  (pg Pool → Aiven / Render / Supabase / CI)
//   - drizzle-orm/pglite         (embedded PostgreSQL engine → tests, offline dev)
// Typing the repositories against the dialect-level PgDatabase keeps a single
// implementation for both, instead of two near-identical copies.
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema.pg";

export type AppPgDatabase = PgDatabase<PgQueryResultHKT, typeof schema>;
