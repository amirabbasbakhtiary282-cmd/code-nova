# NovaVerse (نواورس)

NovaVerse is the progression layer of CodeNova: a world map, quests, skills,
boss battles, achievements, a cosmetic shop, weekly leagues, friends, duels and
squads. It is **not** a second progress system — every point it shows comes from
the same verified activity the rest of the platform records.

This document is the contract: what earns points, what never does, how privacy
works, and what an operator has to know.

---

## 1. Principles

1. **One source of truth.** XP, coins and skill points are written to
   `novaverse_xp_events` only from server-verified activity (a completed lesson
   row, a server-checked exercise submission, a graded quiz attempt).
2. **The browser never decides.** Claiming a quest, passing a boss step or
   winning a duel is always re-evaluated on the server; the request carries an
   identity, never a verdict.
3. **Idempotency over optimism.** Ledger rows are unique per
   `(user_id, source, source_key)`; claims are unique per
   `(user_id, quest_key, period_key)`; achievements, inventory, boss steps and
   league entries are all unique per their natural key. Retrying anything is
   safe.
4. **Cosmetics never buy power.** Shop items change titles/frames only. Nothing
   sold affects XP rate, quest targets, league position or content access.
5. **Private by default.** Other players see `یادگیرنده ناشناس #N` unless they
   explicitly opt in to sharing their name.
6. **Everything is explainable.** Locks say which gate is missing; the coach
   states the evidence behind each suggestion; league grouping states tier and
   activity band.

Feature flag: `NOVAVERSE_ENABLED` (`src/features/novaverse/config.ts`,
default **on**). When off, `/novaverse` returns 404, all `/api/novaverse/*`
routes answer `503 novaverse_disabled`, and navigation entries disappear.

---

## 2. Where things live

| Path | Responsibility |
| --- | --- |
| `src/features/novaverse/config.ts` | caps, rewards, tiers, feature flag, timezone (Asia/Tehran) |
| `src/features/novaverse/period.ts` | timezone-safe day/week/season periods, FNV hashing, `rotatePick` |
| `src/features/novaverse/skills.ts` | skill definitions, level thresholds, course mapping |
| `src/features/novaverse/quests.ts` | quest catalogue, board building, `rotatePick` usage |
| `src/features/novaverse/bosses.ts` | boss definitions (code steps bound to real exercises, quiz steps bound to final exams) |
| `src/features/novaverse/worlds.ts` | regions, gates, unlock rules |
| `src/features/novaverse/catalog.ts` | achievements catalogue, shop items, seasons |
| `src/server/services/novaverse/xp.ts` | projection from verified progress + ledger writes |
| `src/server/services/novaverse/context.ts` | `loadPlayerContext` (the read model for every page) |
| `src/server/services/novaverse/quests.ts` | quest board, claims, daily challenge |
| `src/server/services/novaverse/bosses.ts` | boss board + server grading |
| `src/server/services/novaverse/leagues.ts` | cohorts, standings, public table |
| `src/server/services/novaverse/social.ts` | friends, reports, squads, duels |
| `src/server/services/novaverse/shop.ts` | purchases, equipping, sharing |
| `src/server/services/novaverse/achievements.ts` | evaluation + one-time unlocks |
| `src/server/services/novaverse/coach.ts` | pure rule engine for Nova coach |
| `src/server/services/novaverse/http.ts` | route wrapper: flag → session → rate limit → JSON body → handler |
| `src/server/services/novaverse/guard.ts` | per-user quotas per action |
| `src/app/novaverse/*` | pages (hub, world, quests, skills, bosses, achievements, inventory, leagues, seasons, profile) |
| `src/app/api/novaverse/*` | JSON endpoints |
| `src/components/novaverse/*` | client panels for claims, shop, social, quizzes |

The client components import **types** from server modules only with
`import type`, so no server code is bundled into the browser.

---

## 3. Earning model

| Activity | Source | XP | Coins | Skill |
| --- | --- | --- | --- | --- |
| Lesson completed | `lesson:<course>:<lesson>` | 20 | 6 | course's skill |
| Exercise verified (server) | `exercise:<slug>` | 25 | 8 | course's skill |
| Quiz passed | `quiz:<type>:<course>:<lesson>` | 30 | 10 | course's skill |
| Course completed | `course:<slug>` | 100 | 35 | course's skill |
| Daily challenge | `exercise:<slug>` (same row as the exercise) | 45 | 15 | course's skill |
| Boss step | `boss_step:<boss>:<step>` | 40 | 12 | course's skill |
| Boss defeated | `boss:<bossKey>` | 120 | 45 | — |
| Quest claimed | `quest:<key>:<periodKey>` | quest reward | quest reward | — |
| Duel won | `duel:<id>` | 60 | 25 | exercise's course |
| Season milestone | `season:<id>:<key>` | 80 | 30 | focus skill |

Skill XP is a separate track (`SKILL_XP` in `config.ts`): lessons 8, exercises
14, quizzes 6, boss steps 22, boss completion 40.

Limits: `DAILY_XP_CAP` (700) and `DAILY_COIN_CAP` (260) are enforced **inside**
the insert transaction, so concurrent requests cannot exceed the ceiling; a
clamped write still inserts nothing beyond the remaining budget and reports
`clampedByCap`. The projection itself is idempotent, so it is safe to run on
every page load.

Historical progress (from before NovaVerse existed) is projected with its
original timestamps: `source_created_at` keeps the activity's real date so old
learning is not re-priced and does not inflate today's board.

---

## 4. Rules by feature

### Quests
- 3 daily quests per day, 3 weekly per week, a story chain unlocked one step at
  a time, 3 season quests per season.
- Daily/weekly selection uses `rotatePick(pool, seed, count)` — a seeded
  Fisher–Yates shuffle keyed by `user:dayKey`. Deterministic per reload,
  different across users, and guaranteed to terminate (a pointer-walk version
  could cycle on a subset; regression-tested with 2,000 seeds).
- Claiming re-reads the metric from the ledger for the quest's own period and
  refuses (`incomplete`, `already`, `locked`, `not_found`).

### Bosses
- A boss is defeated only when **every** step is verified. Code steps are real
  runner exercises re-checked by `exercise-validation.ts` (the payload is the
  editor snapshot, never a "passed" flag); quiz steps are graded against the
  final-exam answer key, which never reaches the browser.
- Wrong-but-valid code returns `ok: true, passed: false, awardedXp: 0`; only
  malformed input yields `ok: false`. A step is recorded once.

### Leagues
- Tier from level (bronze → diamond), band from XP in the last 28 days
  (light/steady/active), cohort = season + week + tier + band + room (≤10).
  A newcomer can only meet other newcomers.
- The private cohort hides names unless `share_profile` is on; the optional
  public table only lists opted-in players. There is no user directory and no
  fuzzy search — friend requests require the exact email or username.

### Social
- Friends: request by exact identifier, accept/reject, remove, block, report.
  Blocked pairs can never exchange requests or duels.
- Squads: 3–40 character name, 6-character code from an unambiguous alphabet,
  2–5 members, one squad per user, weekly XP goal 1500, reward claimed once per
  week.
- Duels: friends only, 48-hour deadline, deterministic exercise pick, each side
  submits once, the first verified pass wins, XP paid once.

### Shop & privacy
- Purchases are atomic: coins are deducted only if the balance covers the price;
  if the item is already owned, the deduction is refunded inside the same
  transaction.
- `share_profile` defaults to `false` and is toggled only by the owner.

### Seasons
- 8-week blocks anchored at `SEASON_EPOCH` (2026-01-05), resolved from the
  calendar, not stored. Season XP is a windowed sum; ending a season resets
  season counters and quests but never touches total XP, level, skills,
  achievements, inventory or league history.

---

## 5. HTTP API

All endpoints are `POST` unless noted, require an authenticated, enabled
account, and go through `novaverseRoute` (flag → session → quota → JSON body →
handler → error mapping). Bodies are capped at ~220 KB (code snapshots).

| Endpoint | Body | Notes |
| --- | --- | --- |
| `/api/novaverse/sync` | `{}` | idempotent projection; returns current totals |
| `/api/novaverse/state` (GET) | — | read-only summary for UI/E2E |
| `/api/novaverse/quests/claim` | `{questKey}` | 409 `incomplete`/`already`, 404 `not_found` |
| `/api/novaverse/daily-challenge/claim` | `{}` | 412 until the exercise is verified |
| `/api/novaverse/bosses/submit` | `{bossKey, stepKey, code?}` or `{selectedOptionIds}` | 422 `failed-check` |
| `/api/novaverse/duels` (POST/GET) | `{opponentId, exerciseSlug?}` | 403 `not_friend` |
| `/api/novaverse/duels/[id]/submit` | `{code}` | 410 `expired`, 409 `finished` |
| `/api/novaverse/social` | `{action: request/respond/remove/block/unblock/report, …}` | 403 `blocked`/`self` |
| `/api/novaverse/squads` | `{action: create/join/leave/claim, …}` | 409 `full`/`conflict` |
| `/api/novaverse/shop` | `{action: buy/equip/share, …}` | 409 `insufficient`/`owned` |

Error responses are `{ok: false, error: <code>, message?: <fa>}`. Client panels
map codes to Persian copy (`src/components/novaverse/api.ts`).

Quotas (`NOVAVERSE_RATE_LIMITS`, fixed windows of 60s): sync 12, quest claims
20, boss steps 30, duel creation 6, duel submissions 20, social 30, shop 20.
Exceeding a quota answers `429` with `Retry-After`. The limiter is in-process,
so a scaled deployment should mirror the same limits at the reverse proxy.

---

## 6. UI notes

- Pages are server components under `src/app/novaverse/`; the layout is a shell,
  each page re-resolves the active account (a valid JWT is not proof that the
  account is still enabled).
- `loading.tsx`, `error.tsx` and empty states exist for every list; the error
  screen explicitly says progress is safe.
- The world map is a positioned node graph (`novaverse.css`) with an SVG path
  overlay, keyboard-focusable links, and locked nodes that are not links.
- `prefers-reduced-motion` disables the XP burst and transitions; the XP burst
  is a passive `role="status"` chip fed by the server's `syncedXp`.
- The dashboard shows one compact strip; the header adds one nav entry; the
  profile page links to `/novaverse/profile`. No existing surface was redesigned.

---

## 7. Data model

Fourteen tables (all `ON DELETE cascade` from `users`), created in
`drizzle-pg/0010_novaverse.sql`:

`novaverse_profiles`, `novaverse_xp_events`, `novaverse_skills`,
`novaverse_quest_claims`, `novaverse_achievements`, `novaverse_inventory`,
`novaverse_league_entries`, `novaverse_boss_steps`, `novaverse_squads`,
`novaverse_squad_members`, `novaverse_friendships`, `novaverse_blocks`,
`novaverse_duels`, `novaverse_reports`.

Load-bearing unique indexes: `novaverse_xp_events_user_source_idx`,
`novaverse_quest_claims_user_quest_period_idx`,
`novaverse_achievements_user_key_idx`, `novaverse_inventory_user_item_idx`,
`novaverse_boss_steps_user_step_idx`, `novaverse_squads_code_unique`.

---

## 8. Tests

- `tests/novaverse-core.test.ts` — real PGlite integration: periods/season,
  `rotatePick` termination, ledger idempotency + daily cap, historical
  projection, quest claims, leagues + privacy, boss grading, achievement
  unlocks, shop/inventory atomicity, duels, and the composed player context.
- `tests/postgres-migrations.test.ts` — 42 tables, index list (including the
  NovaVerse unique indexes), cascade on user deletion, duplicate-ledger
  rejection, migration count.

Run `npx vitest run tests/novaverse-core.test.ts` (≈8s) and
`npx vitest run tests/postgres-migrations.test.ts`.

---

## 9. Operations

- Enable/disable with `NOVAVERSE_ENABLED=false` — no migration needed; data is
  preserved.
- Timezone is fixed to `Asia/Tehran` (`NOVAVERSE_TIMEZONE`): day keys roll at
  20:30 UTC. Periods are always `[start, end)` UTC instants derived from the
  key, never from `Date#getDay()`.
- Deleting a user cascades all NovaVerse rows; no orphan ledger evidence.
- Rollback: drop the 14 tables in reverse dependency order (or restore a
  snapshot). Nothing outside `novaverse_*` references them.

---

## 10. Deliberately out of scope

- Real-time PvP, chat, or public lobbies.
- Trading or gifting cosmetics (would create an economy exploit surface).
- Purchasable power of any kind.
- Server-side scheduling jobs (everything is computed on read; the projection is
  idempotent, so a cron is an optimisation, not a requirement).
