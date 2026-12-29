// Shared loader for the NovaVerse pages.
//
// Every page needs the same three things: a proven active account, the player
// context (ledger + profile + world) and the quest board. Centralising it keeps
// the sync/projection logic in one place and guarantees no page forgets the
// account check — the layout is a shell, not an authorization boundary.
import { redirect } from "next/navigation";
import { getActiveAccount } from "@/server/authz/account";
import type { AppRepositories } from "@/server/repositories";
import { getRepositories } from "@/server/repositories";
import { NOVAVERSE_TIMEZONE } from "@/features/novaverse/config";
import type { QuestBoard } from "@/features/novaverse/quests";
import { loadPlayerContext, type PlayerContext } from "./context";
import { loadQuestBoard } from "./quests";

export interface PlayerPage {
  repos: AppRepositories;
  userId: number;
  displayName: string;
  context: PlayerContext;
  board: QuestBoard;
  now: Date;
  timeZone: string;
}

export async function loadPlayerPage(
  options: { skipSync?: boolean; skipAchievements?: boolean } = {},
): Promise<PlayerPage> {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") {
    redirect("/login?callbackUrl=/novaverse");
  }
  if (access.status === "disabled") {
    // The layout already answers with the disabled notice; this is a second
    // line of defence so a page can never render for a disabled account.
    redirect("/dashboard");
  }

  const repos = getRepositories();
  const now = new Date();
  const timeZone = NOVAVERSE_TIMEZONE;
  const context = await loadPlayerContext(repos, access.account.id, {
    now,
    timeZone,
    skipSync: options.skipSync,
    skipAchievements: options.skipAchievements,
  });
  const { board } = await loadQuestBoard(repos, access.account.id, { now, timeZone });

  return {
    repos,
    userId: access.account.id,
    displayName: access.account.name?.trim() || "یادگیرنده نواورس",
    context,
    board,
    now,
    timeZone,
  };
}
