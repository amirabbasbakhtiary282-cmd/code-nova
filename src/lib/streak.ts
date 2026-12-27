import { localDayISO } from "@/lib/dates";

/**
 * Consecutive-day streak in LOCAL time.
 * If the user hasn't studied "today" yet, the streak is still counted from
 * yesterday (grace period) so it doesn't reset in the morning.
 */
export function calcStreak(days: string[]): number {
  if (days.length === 0) return 0;
  const set = new Set(days);
  const cursor = new Date();

  if (!set.has(localDayISO(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let streak = 0;
  while (set.has(localDayISO(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}
