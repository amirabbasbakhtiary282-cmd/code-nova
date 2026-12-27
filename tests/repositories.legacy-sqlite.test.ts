// Regression guard for the legacy SQLite driver, which stays in the repo for
// rollback and for verifying the import. It must keep behaving exactly as it
// did before the PostgreSQL migration — nothing here is allowed to regress
// until the SQLite files are deliberately removed in a later change.
import { createRequire } from "node:module";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getRepositories, resetRepositoriesForTests } from "@/server/repositories";
import type { AppRepositories } from "@/server/repositories";

const requireFromHere = createRequire(import.meta.url);
let sqliteLoadable = false;
try {
  // Loads the native binding; skipped when the platform cannot build it.
  requireFromHere("better-sqlite3");
  sqliteLoadable = true;
} catch {
  sqliteLoadable = false;
}

describe.skipIf(!sqliteLoadable)("legacy sqlite driver (DB_DRIVER=sqlite)", () => {
  let repos: AppRepositories;

  beforeAll(() => {
    process.env.DB_DRIVER = "sqlite";
    resetRepositoriesForTests();
    repos = getRepositories();
  });

  afterAll(() => {
    delete process.env.DB_DRIVER;
    resetRepositoriesForTests();
  });

  it("still stores users, progress and notes through the same interfaces", async () => {
    const user = await repos.users.createUser({
      name: "کاربر قدیمی",
      email: `legacy-${Date.now()}@example.invalid`,
      passwordHash: "legacy-hash",
    });
    expect(user.id).toBeGreaterThan(0);

    await repos.progress.markLessonComplete(user.id, "python", "python-loops", "2026-12-10T09:00:00.000Z");
    const snapshot = await repos.progress.getSnapshot(user.id);
    expect(snapshot.lessons["python:python-loops"].completed).toBe(true);
    expect(snapshot.lessons["python:python-loops"].completedAt).toBe("2026-12-10T09:00:00.000Z");

    await repos.personal.saveNote(user.id, {
      courseSlug: "python",
      lessonSlug: "python-loops",
      body: "یادداشت",
      updatedAt: "2026-12-10T10:00:00.000Z",
    });
    const notes = await repos.personal.listNotes(user.id);
    expect(notes[0].body).toBe("یادداشت");
  });
});
