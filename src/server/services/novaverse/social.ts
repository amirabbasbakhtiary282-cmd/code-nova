// Social layer: friends, squads (team competition), duels, blocking/reporting.
//
// Privacy and safety rules enforced here (not in the UI):
//   • Friend requests are sent to an EXACT email/username lookup — there is no
//     browsable user directory.
//   • Blocking is symmetric in effect: neither side can challenge, invite or be
//     recommended the other, and existing friendship is removed.
//   • Duels only between friends, only with real runner exercises, and every
//     submission is re-validated server-side by the exercise validator.
//   • Losing a duel costs nothing (no XP loss, no streak loss).
import {
  DUEL_DEADLINE_HOURS,
  DUEL_MAX_OPEN,
  NOVAVERSE_TIMEZONE,
  REWARDS,
  SQUAD_MAX_MEMBERS,
} from "@/features/novaverse/config";
import { weekPeriod } from "@/features/novaverse/period";
import { lessonExercises } from "@/content/courses";
import { hashString } from "@/features/novaverse/period";
import { checkExerciseSubmission } from "@/server/services/exercise-validation";
import { awardBonus } from "./xp";
import type { AppRepositories, NovaVerseDuelRecord, NovaVerseSquadRecord } from "@/server/repositories";

export class SocialError extends Error {
  constructor(
    public readonly code:
      | "not_found"
      | "self"
      | "not_friend"
      | "blocked"
      | "limit"
      | "conflict"
      | "full"
      | "invalid"
      | "forbidden"
      | "expired",
    message: string,
  ) {
    super(message);
    this.name = "SocialError";
  }
}

/* -------------------------------- squads -------------------------------- */

export const SQUAD_WEEKLY_GOAL = 1_500;

export interface SquadMemberView {
  userId: number;
  name: string;
  role: string;
  weeklyXp: number;
  isSelf: boolean;
}

export interface SquadView {
  squad: NovaVerseSquadRecord;
  members: SquadMemberView[];
  weeklyXp: number;
  goal: number;
  percent: number;
  claimed: boolean;
  maxMembers: number;
}

export async function loadSquadView(
  repos: AppRepositories,
  userId: number,
  options: { now?: Date; timeZone?: string } = {},
): Promise<SquadView | null> {
  const now = options.now ?? new Date();
  const tz = options.timeZone ?? NOVAVERSE_TIMEZONE;
  const squad = await repos.novaverse.getSquadForUser(userId);
  if (!squad) return null;
  const week = weekPeriod(now, tz);
  const [members, claims] = await Promise.all([
    repos.novaverse.listSquadMembers(squad.id, week.start, week.end),
    repos.novaverse.listClaims(userId),
  ]);
  const weeklyXp = members.reduce((sum, member) => sum + member.weeklyXp, 0);
  return {
    squad,
    members: members.map((member) => ({
      userId: member.userId,
      name: member.name,
      role: member.role,
      weeklyXp: member.weeklyXp,
      isSelf: member.userId === userId,
    })),
    weeklyXp,
    goal: SQUAD_WEEKLY_GOAL,
    percent: Math.min(100, Math.round((weeklyXp / SQUAD_WEEKLY_GOAL) * 100)),
    claimed: claims.some((claim) => claim.questKey === "squad-weekly" && claim.periodKey === week.key),
    maxMembers: SQUAD_MAX_MEMBERS,
  };
}

function makeSquadCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let index = 0; index < 6; index += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export async function createSquad(repos: AppRepositories, userId: number, rawName: string) {
  const name = rawName.trim();
  if (name.length < 3 || name.length > 40) throw new SocialError("invalid", "نام گروه باید بین ۳ تا ۴۰ نویسه باشد.");
  // Collision retry: the unique index is the real guard.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const result = await repos.novaverse.createSquad({ ownerId: userId, name, code: makeSquadCode() });
    if (result.ok) return result;
    if (result.reason === "already_member") throw new SocialError("conflict", "شما در حال حاضر عضو یک گروه هستید.");
    if (result.reason === "code_taken") continue;
  }
  throw new SocialError("conflict", "ساخت گروه ممکن نشد؛ دوباره تلاش کنید.");
}

export async function joinSquadByCode(repos: AppRepositories, userId: number, rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z2-9]{4,10}$/.test(code)) throw new SocialError("invalid", "کد گروه معتبر نیست.");
  const squad = await repos.novaverse.findSquadByCode(code);
  if (!squad) throw new SocialError("not_found", "گروهی با این کد پیدا نشد.");
  const result = await repos.novaverse.joinSquad({ squadId: squad.id, userId, maxSize: SQUAD_MAX_MEMBERS });
  if (result.ok) return result;
  if (result.reason === "full") throw new SocialError("full", "ظرفیت این گروه پر است.");
  if (result.reason === "already_member") throw new SocialError("conflict", "شما از قبل در یک گروه هستید.");
  throw new SocialError("not_found", "این گروه دیگر در دسترس نیست.");
}

export async function leaveSquad(repos: AppRepositories, userId: number) {
  const squad = await repos.novaverse.getSquadForUser(userId);
  if (!squad) throw new SocialError("not_found", "شما عضو گروهی نیستید.");
  await repos.novaverse.leaveSquad(userId);
  // An empty squad is cleaned up by deleting the owner's row too (the owner
  // leaving removes the group for the remaining members as well, because a
  // squad without an owner would be unmanageable).
  if (squad.ownerId === userId) {
    const remaining = await repos.novaverse.listSquadMembers(squad.id, new Date(0), new Date(0));
    for (const member of remaining) {
      await repos.novaverse.leaveSquad(member.userId);
    }
    await repos.novaverse.deleteSquad(squad.id);
  }
}

export async function claimSquadQuest(
  repos: AppRepositories,
  userId: number,
  options: { now?: Date; timeZone?: string } = {},
): Promise<{ ok: true; awardedXp: number; awardedCoins: number } | { ok: false; reason: string }> {
  const now = options.now ?? new Date();
  const tz = options.timeZone ?? NOVAVERSE_TIMEZONE;
  const view = await loadSquadView(repos, userId, { now, timeZone: tz });
  if (!view) return { ok: false, reason: "no_squad" };
  if (view.weeklyXp < view.goal) return { ok: false, reason: "incomplete" };
  if (view.claimed) return { ok: false, reason: "already" };
  const week = weekPeriod(now, tz);
  const claimed = await repos.novaverse.claimQuest(userId, {
    questKey: "squad-weekly",
    periodKey: week.key,
    xp: 60,
    coins: 20,
  });
  if (!claimed) return { ok: false, reason: "already" };
  const award = await awardBonus(repos, userId, {
    source: "quest",
    sourceKey: `squad-weekly:${week.key}`,
    xp: 60,
    coins: 20,
    now,
    timeZone: tz,
  });
  return { ok: true, awardedXp: award.awardedXp, awardedCoins: award.awardedCoins };
}

/* -------------------------------- friends ------------------------------- */

export interface FriendProgressView {
  userId: number;
  name: string;
  weeklyXp: number;
}

export interface SocialOverview {
  friends: FriendProgressView[];
  incomingRequests: Array<{ requesterId: number; name: string; createdAt: Date }>;
  blocked: Array<{ userId: number; name: string }>;
  friendLimit: number;
}

export async function loadSocialOverview(
  repos: AppRepositories,
  userId: number,
  options: { now?: Date; timeZone?: string } = {},
): Promise<SocialOverview> {
  const now = options.now ?? new Date();
  const tz = options.timeZone ?? NOVAVERSE_TIMEZONE;
  const week = weekPeriod(now, tz);
  const [friends, incoming, blocked] = await Promise.all([
    repos.novaverse.listFriends(userId),
    repos.novaverse.listIncomingFriendRequests(userId),
    repos.novaverse.listBlocked(userId),
  ]);
  const limited = friends.slice(0, 20);
  const weekly = await Promise.all(
    limited.map(async (friend) => {
      const sum = await repos.novaverse.sumXpInRange(friend.userId, week.start, week.end);
      return { userId: friend.userId, name: friend.name, weeklyXp: sum.xp };
    }),
  );
  return {
    friends: weekly.sort((a, b) => b.weeklyXp - a.weeklyXp || a.name.localeCompare(b.name)),
    incomingRequests: incoming,
    blocked,
    friendLimit: 50,
  };
}

export async function sendFriendRequest(repos: AppRepositories, userId: number, identifier: string) {
  const target = await repos.novaverse.findUserByIdentifier(identifier);
  if (!target) throw new SocialError("not_found", "کاربری با این ایمیل یا نام کاربری پیدا نشد.");
  if (target.id === userId) throw new SocialError("self", "نمی‌توانی به خودت درخواست دوستی بفرستی.");
  if (await repos.novaverse.isBlocked(userId, target.id)) {
    throw new SocialError("blocked", "امکان ارسال درخواست برای این کاربر وجود ندارد.");
  }
  const status = await repos.novaverse.createFriendRequest(userId, target.id);
  if (status === "blocked") throw new SocialError("blocked", "امکان ارسال درخواست برای این کاربر وجود ندارد.");
  if (status === "existing") throw new SocialError("conflict", "درخواست قبلی در انتظار پاسخ است.");
  if (status === "accepted") throw new SocialError("conflict", "شما از قبل دوست هستید.");
  return { ok: true, name: target.name };
}

export async function respondToFriendRequest(
  repos: AppRepositories,
  userId: number,
  requesterId: number,
  accept: boolean,
) {
  if (!Number.isInteger(requesterId) || requesterId <= 0) throw new SocialError("invalid", "درخواست نامعتبر است.");
  if (requesterId === userId) throw new SocialError("self", "درخواست نامعتبر است.");
  if (await repos.novaverse.isBlocked(userId, requesterId)) {
    throw new SocialError("blocked", "این کاربر مسدود شده است.");
  }
  const ok = await repos.novaverse.respondFriendRequest(userId, requesterId, accept);
  if (!ok) throw new SocialError("not_found", "درخواستی برای پاسخ وجود ندارد.");
  return { ok: true };
}

export async function removeFriend(repos: AppRepositories, userId: number, friendUserId: number) {
  await repos.novaverse.removeFriend(userId, friendUserId);
  return { ok: true };
}

export async function blockUser(repos: AppRepositories, userId: number, targetId: number) {
  if (!Number.isInteger(targetId) || targetId <= 0) throw new SocialError("invalid", "کاربر نامعتبر است.");
  if (targetId === userId) throw new SocialError("self", "مسدود کردن خود ممکن نیست.");
  if (!(await repos.users.findById(targetId))) throw new SocialError("not_found", "کاربر پیدا نشد.");
  await repos.novaverse.blockUser(userId, targetId);
  return { ok: true };
}

export async function unblockUser(repos: AppRepositories, userId: number, targetId: number) {
  await repos.novaverse.unblockUser(userId, targetId);
  return { ok: true };
}

const REPORT_REASONS = new Set(["harassment", "cheating", "spam", "other"]);

export async function reportUser(
  repos: AppRepositories,
  userId: number,
  targetId: number,
  reason: string,
  details: string,
) {
  if (!REPORT_REASONS.has(reason)) throw new SocialError("invalid", "دلیل گزارش معتبر نیست.");
  if (targetId === userId) throw new SocialError("self", "گزارش خود ممکن نیست.");
  if (!(await repos.users.findById(targetId))) throw new SocialError("not_found", "کاربر پیدا نشد.");
  await repos.novaverse.createReport({
    reporterId: userId,
    targetUserId: targetId,
    reason,
    details: typeof details === "string" ? details.slice(0, 1_000) : "",
  });
  return { ok: true };
}

/* --------------------------------- duels -------------------------------- */

export interface DuelView {
  id: number;
  exerciseSlug: string;
  exerciseTitle: string;
  language: string;
  status: string;
  role: "challenger" | "opponent";
  opponent: { userId: number; name: string };
  deadline: Date;
  ownPassed: boolean;
  opponentPassed: boolean;
  won: boolean;
  lost: boolean;
  href: string;
  canSubmit: boolean;
}

const runnerPool = lessonExercises.filter((exercise) => exercise.runnerAvailable);

export function pickDuelExercise(challengerId: number, opponentId: number, salt: number): (typeof runnerPool)[number] {
  const pool = runnerPool.length > 0 ? runnerPool : lessonExercises;
  const index = hashString(`${challengerId}:${opponentId}:${salt}`) % pool.length;
  return pool[index];
}

export async function createDuel(
  repos: AppRepositories,
  userId: number,
  input: { opponentId: number; exerciseSlug?: string },
  options: { now?: Date } = {},
) {
  const now = options.now ?? new Date();
  const opponentId = Number(input.opponentId);
  if (!Number.isInteger(opponentId) || opponentId <= 0) throw new SocialError("invalid", "حریف نامعتبر است.");
  if (opponentId === userId) throw new SocialError("self", "دوئل با خود ممکن نیست.");
  if (!(await repos.novaverse.areFriends(userId, opponentId))) {
    throw new SocialError("not_friend", "دوئل فقط با دوستان امکان‌پذیر است.");
  }
  if (await repos.novaverse.isBlocked(userId, opponentId)) throw new SocialError("blocked", "این کاربر مسدود شده است.");
  const open = await repos.novaverse.countOpenDuels(userId);
  if (open >= DUEL_MAX_OPEN) throw new SocialError("limit", "تعداد دوئل‌های باز شما زیاد است؛ اول آن‌ها را تمام کن.");

  const requested = input.exerciseSlug
    ? runnerPool.find((exercise) => exercise.slug === input.exerciseSlug)
    : null;
  if (input.exerciseSlug && !requested) throw new SocialError("invalid", "تمرین انتخاب‌شده برای دوئل معتبر نیست.");
  const exercise = requested ?? pickDuelExercise(userId, opponentId, now.getTime());
  const deadline = new Date(now.getTime() + DUEL_DEADLINE_HOURS * 3_600_000);
  const duel = await repos.novaverse.createDuel({
    challengerId: userId,
    opponentId,
    exerciseSlug: exercise.slug,
    deadline,
  });
  return duel;
}

export async function loadDuels(
  repos: AppRepositories,
  userId: number,
  options: { now?: Date } = {},
): Promise<DuelView[]> {
  const now = options.now ?? new Date();
  const duels = await repos.novaverse.listDuels(userId, 20);
  const names = new Map<number, string>();
  for (const duel of duels) {
    for (const id of [duel.challengerId, duel.opponentId]) {
      if (names.has(id)) continue;
      const user = await repos.users.findById(id);
      names.set(id, user?.name ?? "یادگیرنده");
    }
  }
  return duels.map((duel) => toDuelView(duel, userId, names, now));
}

function toDuelView(
  duel: NovaVerseDuelRecord,
  userId: number,
  names: Map<number, string>,
  now: Date,
): DuelView {
  const isChallenger = duel.challengerId === userId;
  const opponentId = isChallenger ? duel.opponentId : duel.challengerId;
  const exercise = runnerPool.find((item) => item.slug === duel.exerciseSlug);
  const ownPassed = Boolean(isChallenger ? duel.challengerPassedAt : duel.opponentPassedAt);
  const opponentPassed = Boolean(isChallenger ? duel.opponentPassedAt : duel.challengerPassedAt);
  const expired = duel.deadline.getTime() < now.getTime() && duel.status === "active";
  return {
    id: duel.id,
    exerciseSlug: duel.exerciseSlug,
    exerciseTitle: exercise?.title ?? duel.exerciseSlug,
    language: exercise?.language ?? "javascript",
    status: expired ? "expired" : duel.status,
    role: isChallenger ? "challenger" : "opponent",
    opponent: { userId: opponentId, name: names.get(opponentId) ?? "یادگیرنده" },
    deadline: duel.deadline,
    ownPassed,
    opponentPassed,
    won: duel.winnerId === userId,
    lost: duel.winnerId !== null && duel.winnerId !== userId,
    href: `/lab?exercise=${encodeURIComponent(duel.exerciseSlug)}&novaverse=duel&duel=${duel.id}`,
    canSubmit: !expired && duel.status === "active" && !ownPassed,
  };
}

export type DuelSubmitResult =
  | {
      ok: true;
      passed: boolean;
      won: boolean;
      awardedXp: number;
      awardedCoins: number;
      message: string;
    }
  | { ok: false; reason: "not_found" | "forbidden" | "expired" | "finished" | "failed-check" | "already" };

export async function submitDuelCode(
  repos: AppRepositories,
  userId: number,
  duelId: number,
  code: unknown,
  options: { now?: Date; timeZone?: string } = {},
): Promise<DuelSubmitResult> {
  const now = options.now ?? new Date();
  const tz = options.timeZone ?? NOVAVERSE_TIMEZONE;
  const duel = await repos.novaverse.getDuel(duelId);
  if (!duel) return { ok: false, reason: "not_found" };
  if (duel.challengerId !== userId && duel.opponentId !== userId) return { ok: false, reason: "forbidden" };
  if (duel.status !== "active") return { ok: false, reason: "finished" };
  if (duel.deadline.getTime() < now.getTime()) {
    await repos.novaverse.updateDuel(duel.id, { status: "expired" });
    return { ok: false, reason: "expired" };
  }
  const isChallenger = duel.challengerId === userId;
  const ownPassedAt = isChallenger ? duel.challengerPassedAt : duel.opponentPassedAt;
  if (ownPassedAt) return { ok: false, reason: "already" };

  const check = await checkExerciseSubmission(duel.exerciseSlug, code);
  if (!check.ok) return { ok: false, reason: "failed-check" };

  const opponentPassedAt = isChallenger ? duel.opponentPassedAt : duel.challengerPassedAt;
  await repos.novaverse.updateDuel(
    duel.id,
    isChallenger ? { challengerPassedAt: now } : { opponentPassedAt: now },
  );

  let winnerId: number;
  if (opponentPassedAt) {
    // Both solved it: earliest verified pass wins (opponent's timestamp is
    // already stored and earlier than "now").
    winnerId = isChallenger ? duel.opponentId : duel.challengerId;
  } else {
    winnerId = userId;
  }
  await repos.novaverse.updateDuel(duel.id, { status: "completed", winnerId });

  let awardedXp = 0;
  let awardedCoins = 0;
  if (winnerId === userId) {
    const award = await awardBonus(repos, userId, {
      source: "duel",
      sourceKey: `duel:${duel.id}`,
      xp: REWARDS.duelWin.xp,
      coins: REWARDS.duelWin.coins,
      now,
      timeZone: tz,
    });
    awardedXp = award.awardedXp;
    awardedCoins = award.awardedCoins;
  }

  return {
    ok: true,
    passed: true,
    won: winnerId === userId,
    awardedXp,
    awardedCoins,
    message:
      winnerId === userId
        ? "کدت تأیید شد و دوئل را بردی!"
        : "کدت تأیید شد، اما حریف زودتر حل کرده بود. این بار تجربه‌اش برای تو ماند.",
  };
}
