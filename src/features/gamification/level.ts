// Single source of truth for the XP → level curve.
//
// The dashboard (client, computed from the local progress mirror) and the
// NovaVerse server ledger (computed from verified activity) MUST agree on
// "what level is this XP", otherwise the same learner would see two numbers.
// Both import these two functions instead of re-deriving the formula.
import { XP_PER_LEVEL } from "./achievements";

/** Level 1 at 0 XP; every XP_PER_LEVEL points adds a level. */
export function levelFromXp(xp: number): number {
  if (!Number.isFinite(xp) || xp <= 0) return 1;
  return Math.floor(xp / XP_PER_LEVEL) + 1;
}

/** XP earned inside the current level (0 .. XP_PER_LEVEL - 1). */
export function xpIntoLevel(xp: number): number {
  if (!Number.isFinite(xp) || xp <= 0) return 0;
  return xp % XP_PER_LEVEL;
}

/** XP still needed to reach the next level. */
export function xpToNextLevel(xp: number): number {
  return XP_PER_LEVEL - xpIntoLevel(xp);
}
