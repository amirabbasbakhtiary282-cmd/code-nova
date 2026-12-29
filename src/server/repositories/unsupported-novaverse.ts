// NovaVerse is a PostgreSQL feature (two drivers: node-postgres + PGlite).
//
// The legacy SQLite driver exists only for rollback and the one-off data
// import, and it has no NovaVerse tables. Rather than silently returning
// empty data (which would look like "you have no XP" and hide a misconfigured
// deployment), every NovaVerse call on that driver fails loudly with the same
// RepositoryUnsupportedError the other PostgreSQL-only modules throw.
import type { NovaVerseRepository } from "./types";
import { RepositoryUnsupportedError } from "./errors";

export function createUnsupportedNovaVerseRepository(): NovaVerseRepository {
  const fail = (): never => {
    throw new RepositoryUnsupportedError("NovaVerse requires DB_DRIVER=postgres or pglite");
  };
  return new Proxy({} as NovaVerseRepository, {
    get: () => fail,
  });
}
