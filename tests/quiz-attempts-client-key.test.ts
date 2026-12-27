// Fix 6 — quiz_attempts.client_key is unique per user, not globally.
//
// The key is client-generated (guest localStorage), so two learners can easily
// produce the same value. Uniqueness must therefore be (user_id, client_key):
// idempotent per account, isolated between accounts.
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getPgDb } from "@/db/pg";
import { getRepositories } from "@/server/repositories";
import type { AppRepositories } from "@/server/repositories";

let repos: AppRepositories;
let seq = 0;

async function makeUser(label: string) {
  seq += 1;
  return repos.users.createUser({
    name: `کاربر ${label}`,
    email: `client-key-${label}-${seq}-${Date.now()}@example.com`,
    passwordHash: "not-a-real-hash",
  });
}

beforeAll(async () => {
  repos = getRepositories();
});

describe("client_key uniqueness", () => {
  it("is a composite (user_id, client_key) unique index — the global one is gone", async () => {
    const db = await getPgDb();
    const result = await db.execute<{ indexname: string }>(sql`
      select indexname from pg_indexes where schemaname = 'public' and tablename = 'quiz_attempts'
    `);
    const names = ((result as unknown as { rows?: Array<{ indexname: string }> }).rows ?? []).map(
      (row) => row.indexname,
    );
    expect(names).toContain("quiz_attempts_user_client_key_idx");
    expect(names).not.toContain("quiz_attempts_client_key_idx");
  });

  it("replays idempotently for the same user and key", async () => {
    const user = await makeUser("repeat");
    const input = {
      quizType: "lesson" as const,
      courseSlug: "sql",
      lessonSlug: "sql-joins-relations",
      score: 2,
      total: 3,
      answers: [],
      clientKey: `repeat-key-${Date.now()}`,
      createdAt: "2026-12-18T08:00:00.000Z",
    };

    const first = await repos.quiz.recordAttempt(user.id, input);
    const second = await repos.quiz.recordAttempt(user.id, input);

    expect(second.id).toBe(first.id);
    const attempts = await repos.quiz.listAttempts(user.id, { courseSlug: "sql" });
    expect(attempts).toHaveLength(1);
  });

  it("lets two different users replay the SAME client key independently", async () => {
    const userA = await makeUser("a");
    const userB = await makeUser("b");
    const sharedKey = `shared-${Date.now()}`;

    const a = await repos.quiz.recordAttempt(userA.id, {
      quizType: "course",
      courseSlug: "python",
      score: 5,
      total: 8,
      answers: [],
      clientKey: sharedKey,
      createdAt: "2026-12-18T10:00:00.000Z",
    });
    const b = await repos.quiz.recordAttempt(userB.id, {
      quizType: "course",
      courseSlug: "python",
      score: 6,
      total: 8,
      answers: [],
      clientKey: sharedKey,
      createdAt: "2026-12-18T11:00:00.000Z",
    });

    expect(b.id).not.toBe(a.id);

    const listA = await repos.quiz.listAttempts(userA.id, { quizType: "course", courseSlug: "python" });
    const listB = await repos.quiz.listAttempts(userB.id, { quizType: "course", courseSlug: "python" });
    expect(listA).toHaveLength(1);
    expect(listB).toHaveLength(1);
    expect(listA[0].score).toBe(5);
    expect(listB[0].score).toBe(6);
  });

  it("still allows many rows without a client key (NULLs stay distinct)", async () => {
    const user = await makeUser("nokey");
    for (let i = 0; i < 3; i += 1) {
      await repos.quiz.recordAttempt(user.id, {
        quizType: "lesson",
        courseSlug: "git-github",
        lessonSlug: "git-branches-and-merge",
        score: 1,
        total: 3,
        answers: [],
      });
    }
    const attempts = await repos.quiz.listAttempts(user.id, { courseSlug: "git-github" });
    expect(attempts).toHaveLength(3);
  });
});
