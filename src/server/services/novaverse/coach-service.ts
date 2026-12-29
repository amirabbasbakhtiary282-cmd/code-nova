// Server adapter for the Nova Coach: turns the already-loaded player context
// plus one progress snapshot into the coach's evidence. Kept separate from the
// pure rule engine so the rules stay testable without a database.
import { computeDashboardStats } from "@/features/gamification/stats";
import type { QuestBoard } from "@/features/novaverse/quests";
import { buildCoachEvidence, buildCoachPlan, type CoachPlan } from "./coach";
import type { AppRepositories } from "@/server/repositories";
import type { PlayerContext } from "./context";

export async function loadCoachPlan(
  repos: AppRepositories,
  userId: number,
  context: PlayerContext,
  board: QuestBoard,
): Promise<CoachPlan> {
  let quiz = { passed: 0, taken: 0 };
  let streakDays = 0;
  try {
    const snapshot = await repos.progress.getSnapshot(userId);
    const stats = computeDashboardStats(snapshot);
    const attempts = snapshot.quizAttempts ?? [];
    const passedKeys = new Set(
      attempts
        .filter((attempt) => attempt.passed)
        .map((attempt) => `${attempt.quizType}:${attempt.courseSlug}:${attempt.lessonSlug ?? ""}`),
    );
    quiz = { passed: passedKeys.size, taken: attempts.length };
    streakDays = stats.activity.currentStreak;
  } catch (error) {
    // Coaching degrades to XP-only evidence rather than failing the page.
    console.error("[novaverse] coach quiz evidence unavailable", error instanceof Error ? error.name : "unknown");
  }

  const unlockedRegions = new Set(context.world.filter((region) => region.state !== "locked").map((region) => region.key));

  return buildCoachPlan(
    buildCoachEvidence({
      level: context.level,
      skills: context.skills,
      bosses: context.bosses.map((boss) => ({
        key: boss.key,
        title: boss.title,
        defeated: boss.defeated,
        regionUnlocked: unlockedRegions.has(boss.regionKey),
        percent: boss.percent,
      })),
      dailyQuests: board.daily,
      weeklyQuests: board.weekly,
      quiz,
      streakDays,
      seasonTitle: context.season.title,
      seasonFocusSkill: context.season.focusSkill,
      dayKey: context.dayKey,
    }),
  );
}
