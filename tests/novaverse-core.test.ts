// NovaVerse core engine — real PostgreSQL (PGlite) integration tests.
//
// These cover the security-critical promises:
//   • XP is written once per verified activity (idempotency),
//   • the daily cap is enforced server-side,
//   • historical progress is projected without loss and without re-pricing,
//   • quest/duel/league/boss/shop rules behave on real SQL,
//   • the privacy default hides other players' names.
import { beforeEach, describe, expect, it } from "vitest";
import { getRepositories, resetRepositoriesForTests } from "@/server/repositories";
import { awardBonus, syncVerifiedProgress } from "@/server/services/novaverse/xp";
import { claimQuest, loadQuestBoard } from "@/server/services/novaverse/quests";
import { loadLeagueView } from "@/server/services/novaverse/leagues";
import { loadBossBoard, submitBossStep } from "@/server/services/novaverse/bosses";
import { evaluateAchievements } from "@/server/services/novaverse/achievements";
import { equipItem, purchaseItem, setShareProfile } from "@/server/services/novaverse/shop";
import { createDuel, loadDuels, sendFriendRequest, respondToFriendRequest, submitDuelCode } from "@/server/services/novaverse/social";
import { loadPlayerContext } from "@/server/services/novaverse/context";
import { levelFromXp } from "@/features/gamification/level";
import {
  dayKey,
  dayRangeUtc,
  rotatePick,
  shiftDayKey,
  utcInstant,
  weekKey,
  weekRangeUtc,
} from "@/features/novaverse/period";
import { resolveSeason } from "@/features/novaverse/catalog";
import { BOSSES } from "@/features/novaverse/bosses";
import { lessonExercises } from "@/content/courses";
import { DAILY_XP_CAP, REWARDS } from "@/features/novaverse/config";
import type { AchievementContext } from "@/features/novaverse/catalog";

const TZ = "Asia/Tehran";

let counter = 0;
async function createUser(name = "تست") {
  counter += 1;
  return getRepositories().users.createUser({
    name,
    email: `novaverse-${Date.now()}-${counter}-${Math.random().toString(36).slice(2)}@example.invalid`,
    passwordHash: "x",
  });
}

beforeEach(() => {
  resetRepositoriesForTests();
});

describe("periods (timezone-safe days and weeks)", () => {
  it("rolls the local day over at 20:30 UTC for Asia/Tehran", () => {
    expect(dayKey(new Date("2026-12-29T20:29:59.000Z"), TZ)).toBe("2026-12-29");
    expect(dayKey(new Date("2026-12-29T20:30:00.000Z"), TZ)).toBe("2026-12-30");
    // UTC day and Tehran day intentionally differ at this instant.
    expect(dayKey(new Date("2026-12-29T20:30:00.000Z"), "UTC")).toBe("2026-12-29");
  });

  it("computes a [start, end) UTC range covering exactly one local day", () => {
    const { start, end } = dayRangeUtc("2026-12-30", TZ);
    expect(start.toISOString()).toBe("2026-12-29T20:30:00.000Z");
    expect(end.toISOString()).toBe("2026-12-30T20:30:00.000Z");
    expect(end.getTime() - start.getTime()).toBe(86_400_000);
  });

  it("uses Monday-based ISO week keys and 7-day ranges", () => {
    // 2026-12-30 is a Wednesday → week starts Monday 2026-12-28.
    expect(weekKey(new Date("2026-12-30T10:00:00.000Z"), TZ)).toBe("2026-12-28");
    const range = weekRangeUtc("2026-12-28", TZ);
    expect(range.end.getTime() - range.start.getTime()).toBe(7 * 86_400_000);
    expect(shiftDayKey("2026-12-28", 7)).toBe("2027-01-04");
  });

  it("resolves an 8-week season from the stored epoch", () => {
    const now = new Date("2026-12-30T10:00:00.000Z");
    const season = resolveSeason(now, TZ);
    expect(season.id).toMatch(/^s\d+$/);
    // The season grid is anchored at SEASON_EPOCH and is exactly 8 weeks long.
    expect(season.endDate.getTime() - season.startDate.getTime()).toBe(8 * 7 * 86_400_000);
    expect(now.getTime()).toBeGreaterThanOrEqual(season.startDate.getTime());
    expect(now.getTime()).toBeLessThan(season.endDate.getTime());
    // Boundary is a local Monday midnight (Tehran = UTC+3:30 → 20:30 previous day).
    expect(season.startDate.toISOString()).toMatch(/T20:30:00\.000Z$/);
    expect(utcInstant({ year: 2026, month: 12, day: 7 }, TZ).toISOString()).toBe("2026-12-06T20:30:00.000Z");
  });

  it("rotates the daily pool deterministically and always fills the quota", () => {
    const pool = ["a", "b", "c", "d", "e", "f"];
    // 2_000 seeds × 3 picks: the previous pointer-walk could cycle on a subset
    // and hang forever, which is exactly what this asserts against.
    for (let index = 0; index < 2_000; index += 1) {
      const seed = `u${index}:2026-12-29`;
      const first = rotatePick(pool, seed, 3);
      expect(first).toHaveLength(3);
      expect(new Set(first).size).toBe(3);
      for (const item of first) expect(pool).toContain(item);
      // Stable across calls (a reload must not reshuffle today's quests).
      expect(rotatePick(pool, seed, 3)).toEqual(first);
    }
    expect(rotatePick(pool, "any", 0)).toEqual([]);
    expect(rotatePick([], "any", 3)).toEqual([]);
    // Different users/days do not all get the same three quests.
    const selections = new Set(
      Array.from({ length: 50 }, (_, index) => rotatePick(pool, `u${index}:2026-12-29`, 3).join(",")),
    );
    expect(selections.size).toBeGreaterThan(1);
  });
});

describe("XP ledger", () => {
  it("writes a given (source, sourceKey) exactly once", async () => {
    const user = await createUser();
    const repos = getRepositories();
    await repos.novaverse.ensureProfile(user.id, "s1");
    const dayStart = dayRangeUtc(dayKey(new Date(), TZ), TZ).start;

    const first = await repos.novaverse.awardXp(
      user.id,
      [{ source: "lesson", sourceKey: "js-intro:variables-and-types", xp: 20, coins: 6 }],
      { dayStart, maxXp: DAILY_XP_CAP, maxCoins: 300 },
    );
    expect(first.newEvents).toBe(1);
    expect(first.awardedXp).toBe(20);

    const second = await repos.novaverse.awardXp(
      user.id,
      [{ source: "lesson", sourceKey: "js-intro:variables-and-types", xp: 20, coins: 6 }],
      { dayStart, maxXp: DAILY_XP_CAP, maxCoins: 300 },
    );
    expect(second.newEvents).toBe(0);
    expect(second.awardedXp).toBe(0);
    expect(second.xpTotal).toBe(20);
  });

  it("enforces the daily ceiling atomically", async () => {
    const user = await createUser();
    const repos = getRepositories();
    await repos.novaverse.ensureProfile(user.id, "s1");
    const dayStart = dayRangeUtc(dayKey(new Date(), TZ), TZ).start;
    const result = await repos.novaverse.awardXp(
      user.id,
      [{ source: "exercise", sourceKey: `huge-${Date.now()}`, xp: DAILY_XP_CAP + 500, coins: 10 }],
      { dayStart, maxXp: DAILY_XP_CAP, maxCoins: 300 },
    );
    expect(result.awardedXp).toBe(DAILY_XP_CAP);
    expect(result.clampedByCap).toBe(true);
  });

  it("projects historical progress without changing its value or date", async () => {
    const user = await createUser();
    const repos = getRepositories();
    await repos.progress.markLessonComplete(user.id, "js-intro", "what-is-javascript", "2026-01-02T10:00:00.000Z");
    await repos.progress.markLessonComplete(user.id, "js-intro", "variables-and-types", "2026-01-03T10:00:00.000Z");

    const first = await syncVerifiedProgress(repos, user.id);
    expect(first.awardedXp).toBe(2 * REWARDS.lesson.xp);
    const events = await repos.novaverse.listXpEvents(user.id, new Date(0), null, 50);
    const lessonDates = events
      .filter((event) => event.source === "lesson")
      .map((event) => event.createdAt.toISOString())
      .sort();
    expect(lessonDates).toEqual(["2026-01-02T10:00:00.000Z", "2026-01-03T10:00:00.000Z"]);

    // Idempotent: a second projection writes nothing.
    const second = await syncVerifiedProgress(repos, user.id);
    expect(second.awardedXp).toBe(0);
    expect(second.newEvents).toBe(0);

    const profile = await repos.novaverse.getProfile(user.id);
    expect(profile?.xpTotal).toBe(2 * REWARDS.lesson.xp);
    expect(levelFromXp(profile?.xpTotal ?? 0)).toBe(1);
  });
});

describe("quests", () => {
  it("counts only verified activity and pays a claim once", async () => {
    const user = await createUser();
    const repos = getRepositories();
    const now = new Date();
    // Cover every possible daily metric so the assertion does not depend on
    // today's deterministic rotation for this account.
    const dayStart = dayRangeUtc(dayKey(now, TZ), TZ).start;
    await repos.novaverse.ensureProfile(user.id, "s1");
    await repos.novaverse.awardXp(
      user.id,
      [
        { source: "lesson", sourceKey: "quest-lesson", xp: 20, coins: 6 },
        { source: "exercise", sourceKey: "quest-exercise", xp: 25, coins: 8 },
        { source: "quiz", sourceKey: "quest-quiz", xp: 30, coins: 10 },
        { source: "boss_step", sourceKey: "quest-boss", xp: 40, coins: 12 },
        { source: "duel", sourceKey: "quest-duel", xp: 60, coins: 25 },
      ],
      { dayStart, maxXp: 5_000, maxCoins: 1_000 },
    );

    const board = await loadQuestBoard(repos, user.id, { now, timeZone: TZ });
    const target = board.board.daily.find((quest) => quest.completed && !quest.claimed);
    expect(target).toBeTruthy();
    if (!target) return;

    const first = await claimQuest(repos, user.id, target.key, { now, timeZone: TZ });
    expect(first.ok).toBe(true);
    const xpAfterFirst = (await repos.novaverse.getProfile(user.id))?.xpTotal ?? 0;
    expect(xpAfterFirst).toBeGreaterThan(0);

    const second = await claimQuest(repos, user.id, target.key, { now, timeZone: TZ });
    expect(second).toEqual({ ok: false, reason: "already" });
    expect((await repos.novaverse.getProfile(user.id))?.xpTotal).toBe(xpAfterFirst);
  });

  it("refuses claims for incomplete quests", async () => {
    const user = await createUser();
    const repos = getRepositories();
    const now = new Date();
    const board = await loadQuestBoard(repos, user.id, { now, timeZone: TZ });
    const incomplete = board.board.daily.find((quest) => !quest.completed);
    expect(incomplete).toBeTruthy();
    if (!incomplete) return;
    const result = await claimQuest(repos, user.id, incomplete.key, { now, timeZone: TZ });
    expect(result).toEqual({ ok: false, reason: "incomplete" });
  });
});

describe("leagues", () => {
  it("groups by tier and activity band, and hides names by default", async () => {
    const newbie = await createUser("تازه‌کار");
    const veteran = await createUser("حرفه‌ای");
    const repos = getRepositories();
    const now = new Date();

    // Give the veteran a lot of XP so the tier/band differ.
    await repos.novaverse.ensureProfile(veteran.id, "s1");
    const dayStart = dayRangeUtc(dayKey(now, TZ), TZ).start;
    await repos.novaverse.awardXp(
      veteran.id,
      [{ source: "course", sourceKey: "legacy-course", xp: 5_000, coins: 1_000 }],
      { dayStart, maxXp: 10_000, maxCoins: 5_000 },
    );

    const newbieView = await loadLeagueView(repos, newbie.id, 1, "s1", now, TZ, levelFromXp);
    const veteranView = await loadLeagueView(repos, veteran.id, levelFromXp(5_000), "s1", now, TZ, levelFromXp);

    expect(newbieView.tier.key).toBe("bronze");
    expect(veteranView.tier.key).not.toBe("bronze");
    expect(newbieView.cohortKey).not.toBe(veteranView.cohortKey);
    expect(newbieView.band).toBe("light");
    expect(veteranView.band).toBe("active");

    // The newbie's own row shows a name; other players' names do not leak.
    const self = newbieView.standings.find((row) => row.isSelf);
    expect(self?.label).toContain("تازه‌کار");
    expect(newbieView.standings.length).toBe(1);
  });

  it("shows a shared profile name only after the player opts in", async () => {
    const first = await createUser("اولی");
    const second = await createUser("دومی");
    const repos = getRepositories();
    const now = new Date();
    const dayStart = dayRangeUtc(dayKey(now, TZ), TZ).start;
    for (const user of [first, second]) {
      await repos.novaverse.ensureProfile(user.id, "s1");
      await repos.novaverse.awardXp(
        user.id,
        [{ source: "lesson", sourceKey: `l-${user.id}`, xp: 10, coins: 1 }],
        { dayStart, maxXp: 1_000, maxCoins: 100 },
      );
      await loadLeagueView(repos, user.id, 1, "s1", now, TZ, levelFromXp);
    }

    const before = await loadLeagueView(repos, first.id, 1, "s1", now, TZ, levelFromXp);
    const otherBefore = before.standings.find((row) => !row.isSelf);
    expect(otherBefore?.label).toContain("یادگیرنده ناشناس");

    await setShareProfile(repos, second.id, true, "s1");
    const after = await loadLeagueView(repos, first.id, 1, "s1", now, TZ, levelFromXp);
    const otherAfter = after.standings.find((row) => !row.isSelf);
    expect(otherAfter?.label).toBe("دومی");
  });
});

describe("boss battles", () => {
  it("rejects bad code, accepts verified code once, and rewards completion once", async () => {
    const user = await createUser();
    const repos = getRepositories();
    const now = new Date();
    await repos.novaverse.ensureProfile(user.id, "s1");

    const boss = BOSSES.find((item) => item.key === "html-gatekeeper");
    expect(boss).toBeTruthy();
    if (!boss) return;
    const step = boss.steps.find((item) => item.kind === "code");
    expect(step?.kind).toBe("code");
    if (!step || step.kind !== "code") return;

    const bad = await submitBossStep(
      repos,
      user.id,
      { bossKey: boss.key, stepKey: step.key, code: JSON.stringify({ html: "", css: "", js: "" }) },
      { now, timeZone: TZ, seasonId: "s1" },
    );
    // The submission is well-formed but fails the server-side check: the API
    // answers OK with `passed: false` (a learning event) and pays nothing.
    expect(bad.ok).toBe(true);
    if (bad.ok) {
      expect(bad.passed).toBe(false);
      expect(bad.awardedXp).toBe(0);
    }

    // Non-JSON payloads are rejected as invalid input, not graded.
    const garbage = await submitBossStep(
      repos,
      user.id,
      { bossKey: boss.key, stepKey: step.key, code: "not-json" },
      { now, timeZone: TZ, seasonId: "s1" },
    );
    expect(garbage.ok).toBe(false);

    const passing = JSON.stringify({ html: "<h1>سلام نووا</h1><p>این یک تمرین واقعی است</p>", css: "", js: "" });
    const first = await submitBossStep(
      repos,
      user.id,
      { bossKey: boss.key, stepKey: step.key, code: passing },
      { now, timeZone: TZ, seasonId: "s1" },
    );
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.passed).toBe(true);
    expect(first.awardedXp).toBeGreaterThan(0);

    const repeat = await submitBossStep(
      repos,
      user.id,
      { bossKey: boss.key, stepKey: step.key, code: passing },
      { now, timeZone: TZ, seasonId: "s1" },
    );
    expect(repeat.ok).toBe(true);
    if (!repeat.ok) return;
    expect(repeat.alreadyRecorded).toBe(true);
    expect(repeat.awardedXp).toBe(0);

    // Finish the remaining steps to defeat the boss.
    let last;
    for (const item of boss.steps) {
      last = await submitBossStep(
        repos,
        user.id,
        item.kind === "code"
          ? { bossKey: boss.key, stepKey: item.key, code: passing }
          : { bossKey: boss.key, stepKey: item.key, selectedOptionIds: [] },
        { now, timeZone: TZ, seasonId: "s1" },
      );
    }
    expect(last?.ok).toBe(true);
    if (last && last.ok) expect(last.bossDefeated).toBe(true);

    const inventory = await repos.novaverse.listInventory(user.id);
    expect(inventory.map((item) => item.itemKey)).toContain(boss.rewardItemKey);

    const board = await loadBossBoard(repos, user.id, "s1");
    expect(board.defeatedCount).toBe(1);
  });
});

describe("achievements", () => {
  it("unlocks each achievement once and grants its cosmetic", async () => {
    const user = await createUser();
    const repos = getRepositories();
    const context: AchievementContext = {
      activity: {
        lessonsCompleted: 1,
        exercisesCompleted: 0,
        quizzesPassed: 0,
        quizzesTaken: 0,
        coursesCompleted: 0,
        currentStreak: 0,
        notesWritten: 0,
        bookmarksSaved: 0,
        xp: 20,
        level: 1,
        xpIntoLevel: 20,
        totalLessons: 80,
        completionPercent: 1,
      },
      xpTotal: 20,
      level: 1,
      bossesDefeated: 1,
      bossSteps: 3,
      questsClaimed: 1,
      dailyQuestsClaimed: 1,
      weeklyQuestsClaimed: 0,
      duelWins: 0,
      friends: 0,
      squadMembers: 0,
      seasonXp: 20,
      topSkillLevel: 1,
      skillsAtLevel2: 0,
      league: { tier: "bronze", rank: 4 },
    };

    const first = await evaluateAchievements(repos, user.id, context);
    const firstKeys = first.newlyUnlocked.map((item) => item.key);
    expect(firstKeys).toContain("first-lesson");
    expect(firstKeys).toContain("first-boss");
    expect(first.grantedItems).toContain("badge-boss-slayer");

    const second = await evaluateAchievements(repos, user.id, context);
    expect(second.newlyUnlocked).toEqual([]);

    // Secret achievements stay masked until unlocked.
    const secret = second.views.find((view) => view.key === "secret-night-owl");
    expect(secret?.title).toBe("دستاورد مخفی");
  });
});

describe("shop and inventory", () => {
  it("never sells while the balance is short, and never charges twice", async () => {
    const user = await createUser();
    const repos = getRepositories();
    await repos.novaverse.ensureProfile(user.id, "s1");

    const poor = await purchaseItem(repos, user.id, "title-explorer", "s1");
    expect(poor).toEqual({ ok: false, reason: "insufficient" });

    const dayStart = dayRangeUtc(dayKey(new Date(), TZ), TZ).start;
    await repos.novaverse.awardXp(
      user.id,
      [{ source: "course", sourceKey: "coins-seed", xp: 0, coins: 500 }],
      { dayStart, maxXp: DAILY_XP_CAP, maxCoins: 5_000 },
    );

    const bought = await purchaseItem(repos, user.id, "title-explorer", "s1");
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;
    expect(bought.coins).toBeLessThan(500);

    const again = await purchaseItem(repos, user.id, "title-explorer", "s1");
    expect(again).toEqual({ ok: false, reason: "owned" });

    const equip = await equipItem(repos, user.id, "title-explorer", "s1");
    expect(equip.ok).toBe(true);
    const profile = await repos.novaverse.getProfile(user.id);
    expect(profile?.equippedTitle).toBe("title-explorer");

    const notOwned = await equipItem(repos, user.id, "frame-legend", "s1");
    expect(notOwned).toEqual({ ok: false, reason: "not-owned" });

    // Earned-only items cannot be bought.
    const earned = await purchaseItem(repos, user.id, "title-archon", "s1");
    expect(earned).toEqual({ ok: false, reason: "not-purchasable" });
  });
});

describe("duels", () => {
  it("requires friendship, validates code server-side, and pays the winner once", async () => {
    const challenger = await createUser("چالشگر");
    const opponent = await createUser("حریف");
    const repos = getRepositories();
    const now = new Date();
    await repos.novaverse.ensureProfile(challenger.id, "s1");
    await repos.novaverse.ensureProfile(opponent.id, "s1");

    await expect(
      createDuel(repos, challenger.id, { opponentId: opponent.id }, { now }),
    ).rejects.toMatchObject({ code: "not_friend" });

    await sendFriendRequest(repos, challenger.id, opponent.email);
    await respondToFriendRequest(repos, opponent.id, challenger.id, true);

    // Pick a real HTML runner exercise so the crafted solution is valid for
    // the same validator the product uses.
    const htmlExercise = lessonExercises.find((item) => item.runnerAvailable && item.language === "html");
    expect(htmlExercise).toBeTruthy();
    if (!htmlExercise) return;
    const duel = await createDuel(
      repos,
      challenger.id,
      { opponentId: opponent.id, exerciseSlug: htmlExercise.slug },
      { now },
    );
    const duelView = await loadDuels(repos, opponent.id, { now });
    expect(duelView.some((item) => item.id === duel.id)).toBe(true);

    // Opponent submits invalid code → rejected, no winner.
    const invalid = await submitDuelCode(repos, opponent.id, duel.id, JSON.stringify({ html: "", css: "", js: "" }), { now, timeZone: TZ });
    expect(invalid.ok).toBe(false);

    const passing = JSON.stringify({ html: "<h1>دوئل</h1><p>من بردم</p>", css: "", js: "" });
    const win = await submitDuelCode(repos, opponent.id, duel.id, passing, { now, timeZone: TZ });
    expect(win.ok).toBe(true);
    if (!win.ok) return;
    expect(win.passed).toBe(true);
    expect(win.won).toBe(true);
    expect(win.awardedXp).toBe(REWARDS.duelWin.xp);

    // The challenger cannot win after the opponent already solved it.
    const late = await submitDuelCode(repos, challenger.id, duel.id, passing, { now, timeZone: TZ });
    expect(late.ok).toBe(false);

    const xpAfter = (await repos.novaverse.getProfile(opponent.id))?.xpTotal ?? 0;
    expect(xpAfter).toBe(REWARDS.duelWin.xp);
  });
});

describe("player context", () => {
  it("builds level, world, quests, boss and league views from stored evidence", async () => {
    const user = await createUser("نووایی");
    const repos = getRepositories();
    await repos.progress.markLessonComplete(user.id, "html-basics", "what-is-html", "2026-01-02T10:00:00.000Z");
    const context = await loadPlayerContext(repos, user.id);
    expect(context.level).toBe(1);
    expect(context.xpTotal).toBeGreaterThanOrEqual(REWARDS.lesson.xp);
    expect(context.world.length).toBeGreaterThan(0);
    expect(context.world[0].state).not.toBe("locked");
    expect(context.skills.find((skill) => skill.key === "html")?.xp).toBeGreaterThan(0);
    expect(context.league.tier.key).toBe("bronze");
    expect(context.achievements.views.length).toBeGreaterThan(10);
    expect(context.dailyChallenge.dayKey).toBe(context.dayKey);
  });
});
