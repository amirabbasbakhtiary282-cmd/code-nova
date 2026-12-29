// Timezone-correct day / week / season boundaries for NovaVerse.
//
// Why this exists: the dashboard's daily missions use the learner's *local*
// browser day, while the server ledger needs one deterministic, shared day
// for quests, caps and leagues — otherwise "today" would depend on the
// caller's clock and a VPN would reset a daily quest. NovaVerse therefore
// pins all server-side periods to NOVAVERSE_TIMEZONE (Asia/Tehran by
// default), and every boundary is computed from an injectable `now` so the
// day-rollover rules are unit-testable without touching the system clock.
//
// Timestamps are stored as `timestamptz` (UTC). These helpers convert a zoned
// local day key into an exact UTC instant range. No DST in Asia/Tehran since
// 2022, but the calculation is generic (two-pass offset resolution).

export interface LocalDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

function partsInZone(date: Date, timeZone: string): Record<string, number> {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const out: Record<string, number> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") out[part.type] = Number(part.value);
  }
  return out;
}

/** Offset of `timeZone` at instant `date`, in milliseconds (east of UTC > 0). */
export function zoneOffsetMs(date: Date, timeZone: string): number {
  const parts = partsInZone(date, timeZone);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Exact UTC instant for a wall-clock time in `timeZone`. */
export function utcInstant(
  parts: LocalDateParts,
  timeZone: string,
  hour = 0,
  minute = 0,
): Date {
  const naive = Date.UTC(parts.year, parts.month - 1, parts.day, hour, minute, 0, 0);
  const firstGuess = new Date(naive - zoneOffsetMs(new Date(naive), timeZone));
  // Second pass: resolve the offset at the corrected instant (handles zones
  // whose offset differs at the initial guess, e.g. around a transition).
  return new Date(naive - zoneOffsetMs(firstGuess, timeZone));
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function toDayKey(parts: LocalDateParts): string {
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

export function parseDayKey(key: string): LocalDateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/** Local calendar day of an instant (YYYY-MM-DD). */
export function dayKey(date: Date, timeZone: string): string {
  return toDayKey(partsInZone(date, timeZone) as unknown as LocalDateParts);
}

/** Local ISO week key: the Monday of that week as YYYY-MM-DD. */
export function weekKey(date: Date, timeZone: string): string {
  const parts = partsInZone(date, timeZone);
  const local = Date.UTC(parts.year, parts.month - 1, parts.day);
  const weekday = new Date(local).getUTCDay(); // 0 = Sunday
  const shift = weekday === 0 ? 6 : weekday - 1; // Monday-based
  const monday = new Date(local - shift * 86_400_000);
  return `${monday.getUTCFullYear()}-${pad(monday.getUTCMonth() + 1)}-${pad(monday.getUTCDate())}`;
}

/** Shift a YYYY-MM-DD key by N days (pure calendar arithmetic). */
export function shiftDayKey(key: string, days: number): string {
  const parts = parseDayKey(key);
  if (!parts) return key;
  const base = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  base.setUTCDate(base.getUTCDate() + days);
  return `${base.getUTCFullYear()}-${pad(base.getUTCMonth() + 1)}-${pad(base.getUTCDate())}`;
}

/** UTC [start, end) range of a local calendar day. */
export function dayRangeUtc(key: string, timeZone: string): { start: Date; end: Date } {
  const parts = parseDayKey(key);
  if (!parts) {
    const now = new Date();
    return { start: now, end: now };
  }
  return {
    start: utcInstant(parts, timeZone),
    end: utcInstant(parseDayKey(shiftDayKey(key, 1)) as LocalDateParts, timeZone),
  };
}

/** UTC [start, end) range of the local Mon–Sun week starting at `key`. */
export function weekRangeUtc(key: string, timeZone: string): { start: Date; end: Date } {
  return {
    start: dayRangeUtc(key, timeZone).start,
    // Start of the day *after* the seventh day — exactly 7 local days.
    end: dayRangeUtc(shiftDayKey(key, 7), timeZone).start,
  };
}

/**
 * Period descriptor used by quests, caps and leagues. `key` is what gets
 * stored, so a claim made today can never be replayed tomorrow.
 */
export interface Period {
  kind: "day" | "week";
  key: string;
  start: Date;
  end: Date;
}

export function dayPeriod(now: Date, timeZone: string): Period {
  const key = dayKey(now, timeZone);
  return { kind: "day", key, ...dayRangeUtc(key, timeZone) };
}

export function weekPeriod(now: Date, timeZone: string): Period {
  const key = weekKey(now, timeZone);
  return { kind: "week", key, ...weekRangeUtc(key, timeZone) };
}

/** Whole weeks between two Monday keys (used for season numbering). */
export function weeksBetween(startKey: string, endKey: string): number {
  const start = parseDayKey(startKey);
  const end = parseDayKey(endKey);
  if (!start || !end) return 0;
  const startUtc = Date.UTC(start.year, start.month - 1, start.day);
  const endUtc = Date.UTC(end.year, end.month - 1, end.day);
  return Math.floor((endUtc - startUtc) / (7 * 86_400_000));
}

/** Deterministic 32-bit hash (FNV-1a) — stable rotation seeds. */
export function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Deterministically pick `count` distinct items from `items`, rotated by
 * `seed`. Same seed → same selection (so a page reload never reshuffles a
 * quest), different user/day → different selection (so quests never feel
 * identical for everyone). Implemented as a seeded Fisher–Yates shuffle: every
 * item is reachable and the loop always terminates (the previous pointer-walk
 * implementation could cycle on a subset and never fill the quota).
 */
export function rotatePick<T>(items: readonly T[], seed: string, count: number): T[] {
  if (items.length === 0 || count <= 0) return [];
  const shuffled = [...items];
  // LCG seeded by the FNV hash — deterministic across Node/browsers.
  let state = hashString(seed) || 1;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapWith = Math.floor(next() * (index + 1));
    [shuffled[index], shuffled[swapWith]] = [shuffled[swapWith], shuffled[index]];
  }
  return shuffled.slice(0, Math.min(count, shuffled.length));
}
