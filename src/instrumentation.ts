// Next.js instrumentation hook: runs once when the Node.js server starts.
//
// It warms the EMBEDDED database only (DB_DRIVER=pglite: local development and
// the disposable E2E database). Without it, the first request that touches the
// database pays the whole bootstrap — WASM start, migration check, content
// seed. In the E2E suite that made the first registrations take ~13 s, which
// pushed the 20 s post-registration waits over the limit on the slower CI
// browser runners. The warm-up runs before the server accepts traffic.
//
// A managed PostgreSQL (DB_DRIVER=postgres) is never touched here: it keeps its
// explicit `npm run db:migrate` / `db:seed` steps, and a boot must not depend on
// a remote database being reachable. Errors are logged by name only and never
// stop the server from starting.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  try {
    const { getPgDb, resolveDbDriver } = await import("@/db/pg");
    if (resolveDbDriver() !== "pglite") return;
    await getPgDb();
  } catch (error) {
    console.error("[instrumentation] embedded database warm-up failed:", error instanceof Error ? error.name : "unknown");
  }
}
