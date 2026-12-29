// Achievement evaluation + persistence.
//
// Thresholds live in the catalogue (pure), evaluation reads the SAME server
// evidence as everything else, and unlocking writes an idempotent row. Reward
// items are granted exactly once because inventory grants are also unique.
// A cosmetic reward never affects XP, so a duplicate grant would be harmless
// anyway — but it is still impossible.
import {
  ACHIEVEMENT_CATALOG,
  evaluateCatalog,
  getAchievement,
  getShopItem,
  type AchievementContext,
  type AchievementView,
} from "@/features/novaverse/catalog";
import type { AppRepositories } from "@/server/repositories";

export interface AchievementEvaluation {
  views: AchievementView[];
  newlyUnlocked: AchievementView[];
  grantedItems: string[];
  total: number;
  unlockedCount: number;
}

export async function evaluateAchievements(
  repos: AppRepositories,
  userId: number,
  context: AchievementContext,
  options: { persist?: boolean } = {},
): Promise<AchievementEvaluation> {
  const persist = options.persist ?? true;
  const unlocked = await repos.novaverse.listUnlockedAchievements(userId);
  const unlockedSet = new Set(unlocked);
  const newlyUnlocked: AchievementView[] = [];
  const grantedItems: string[] = [];

  // Evaluate against the current evidence. Only achievements that reached the
  // target AND are not yet unlocked are candidates.
  for (const achievement of ACHIEVEMENT_CATALOG) {
    if (unlockedSet.has(achievement.key)) continue;
    const { current, target } = achievement.progress(context);
    if (target <= 0 || current < target) continue;
    if (persist) {
      const inserted = await repos.novaverse.unlockAchievement(userId, achievement.key);
      if (!inserted) continue;
    }
    unlockedSet.add(achievement.key);
    const view = evaluateCatalog(context, [...unlockedSet]).find((item) => item.key === achievement.key);
    if (view) newlyUnlocked.push(view);
  }

  // Grant cosmetics that belong to unlocked achievements exactly once.
  for (const key of unlockedSet) {
    const definition = getAchievement(key);
    if (!definition?.rewardItemKey) continue;
    if (!getShopItem(definition.rewardItemKey)) continue;
    if (!persist) continue;
    const granted = await repos.novaverse.grantItem(userId, definition.rewardItemKey, "achievement");
    if (granted) grantedItems.push(definition.rewardItemKey);
  }

  const views = evaluateCatalog(context, [...unlockedSet]).sort((a, b) => {
    if (a.unlocked !== b.unlocked) return a.unlocked ? 1 : -1;
    return b.percent - a.percent || a.key.localeCompare(b.key);
  });

  return {
    views,
    newlyUnlocked,
    grantedItems,
    total: views.length,
    unlockedCount: views.filter((view) => view.unlocked).length,
  };
}
