# PROJECT CONTEXT — CodeNova

> **Status of this document:** Verified during the Stage 0 repository audit
> (2026-12-28) by reading the actual code, running the suite, and inspecting
> merged PRs #10 and #11. Where a claim is based on a doc, it is cross-checked
> against the implementation — and deviations are called out.
>
> **Branch:** `arena/96b70f60-code-nova` (PR #12) — Stage 0 docs, Stage 1.1
> account lifecycle, the Courses admin module (`020f642`) and the Content
> Studio (lessons/exercises as DB entities with revisions).
> Base: `b44c43f` (= `main` HEAD, merge of PR #11).
> **Constraint reminder:** Render Auto Deploy is OFF; no deployment, no
> production migration/seed/SQL, no production-data access in this stage.

---

## 1. Verified architecture & technology stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js 16 (App Router, **Turbopack**) | `next.config.ts` |
| Language | TypeScript (strict) | `tsc --noEmit` clean |
| Styling | Tailwind v4 + a hand-written CSS token layer | `src/app/design-system.css`, `globals.css` |
| Animation | `framer-motion` | |
| Code editor | Monaco (`@monaco-editor/react`) | used by `/lab` |
| Runtime DB | **PostgreSQL** (Drizzle ORM, `drizzle-orm/node-postgres` + `pg` Pool) | primary DB in every environment |
| Embedded DB | **PGlite** (`@electric-sql/pglite`, real Postgres in WASM) | zero-config local default + test engine |
| Legacy DB | `better-sqlite3` + Drizzle SQLite | **import/rollback only**; not used at runtime |
| Auth | NextAuth (Auth.js) v5, Credentials + **JWT session**, `bcryptjs` (cost 10) | |
| Reference-only | Prisma 7 + `@prisma/adapter-mariadb` (MySQL schema) | in `prisma/`, **never used at runtime** |
| Fonts | `@fontsource/vazirmatn` (sans) + `@fontsource/jetbrains-mono` (mono) | **no Google Fonts** (offline build) |
| Tests | Vitest (node, forks) + Playwright (chromium/firefox/webkit) | |

### Layered request flow

```
UI / Server Actions / Route Handlers
        │  depend only on repository INTERFACES (no driver import)
        ▼
src/server/repositories/types.ts   ← data contract
        │
        ▼
src/server/repositories/index.ts  ← ONLY place the driver is chosen (getRepositories)
        │
        ├─ postgres.ts  (default)  Drizzle → pg Pool → DATABASE_URL (Aiven / Render / Supabase / CI)
        ├─ sqlite.ts    (legacy)  Drizzle → better-sqlite3 (rollback + import source)
        └─ (pglite is selected through the postgres.ts path via the same code)
```

**Driver selection** (`src/db/pg.ts → resolveDbDriver`):
1. `DB_DRIVER` (`postgres` | `pglite` | `sqlite` | `auto`)
2. `DATABASE_URL` starting `postgres://|postgresql://` → postgres
3. pglite fallback — **but in production a missing `DATABASE_URL` is a hard error**, not a silent downgrade.

### Edge vs server authorization (Next 16 proxy)
- `src/proxy.ts` (successor of middleware) uses the **edge-safe** `src/auth.config.ts` (JWT verify only, no DB).
- It gates `/dashboard`, `/profile`, `/admin`: guests → `/login?callbackUrl=…`.
- **It does NOT decide the `admin` role** (no DB at the edge). `/admin` layout/pages/API re-check the role server-side and answer `403`. `/api/admin/*` is deliberately **excluded** from the proxy so callers get JSON `401/403`, not an HTML redirect.
- `next.config.ts` requires `experimental.authInterrupts: true` — without it `forbidden()/unauthorized()` throw and the admin boundary returns 500 instead of 403/401.

---

## 2. Implemented features vs placeholders (verified)

### Real, working features
- **10 courses / 82 lessons / 164 exercises** (QA-verified: `npm run qa:content`) with real prose, runnable HTML/CSS/JS examples (`outputPreview`), key-point/mistake/quiz data.
- **Quiz engine**: per-lesson quizzes (296 questions total), 4-option with explanations and **server-side answer keys**; pass threshold **60%** (`src/features/quiz/grading.ts`).
- **Progress engine**: local-first store, `useSyncExternalStore` snapshot cache, guest→account merge that **preserves completion dates**, server persistence under `lesson_progress`/`quiz_attempts`/`submissions`/`submission_history`/`lesson_notes`/`lesson_bookmarks`.
- **Lab**: Monaco editor + sandboxed `srcdoc` iframe preview (`src/features/lab`), guest/account draft isolation.
- **Auth**: register (server-validated), credentials login, JWT session, timing-equalized login (`bcrypt` dummy compare for unknown emails).
- **Gamification**: streak, stats, achievements modules (`src/features/gamification`).
- **Public pages**: landing, courses list, course/lesson views, exercises, lab, dashboard, profile, login, register.
- **Admin — Phase 1 (PR #10)**: server-guarded `/admin` subtree; `robots: noindex`; RTL `401/403` pages; real dashboard `getOverviewStats()` (COUNTs, **never fabricated zeros**); modular nav; `GET /api/admin/overview` (401/403/200/500); transparent placeholders for every not-yet-built module.
- **Admin — Phase 2 (PR #11)**: `/admin/users` real list (server-side search, role/date filters, allowlisted sort `newest|oldest|name|email`, 20/page pagination); `/admin/users/[id]` details (no password/token columns ever returned); grant/revoke `mentor`/`admin` via confirmed Server Actions; **race-safe** writes (one transaction + `pg_advisory_xact_lock`); self-action & last-admin guards; full **audit_logs** (non-sensitive meta only); API re-checks permission; actor id from session, never the form.
- **Admin — Stage 1.1 (this branch)**: account lifecycle — `users.disabled_at` (nullable, NULL = enabled); login rejected for disabled accounts (indistinguishable from other failures); **every** server-side account check (`getActiveAccount` in `src/server/authz/account.ts`) re-reads the user from the DB on each request, so an existing session dies on the next request and re-enabling restores access with no token surgery; `/dashboard` + `/profile` render a dedicated Persian «حساب شما غیرفعال شده است» notice; `/api/progress*` answer 403 `account_disabled`; admin **disable/enable** with confirmation, race-safe writes (same advisory lock), `self_action` + `last_active_admin` (enabled-admins-only counting) guards, audit rows (`admin.user.account.disable|enable` + `admin.user.denied`); list gained a `status` filter (`all|enabled|disabled`), a status badge column, and the REST list accepts `?status=` (400 on unknown values).
- **Admin — Courses module (this branch, `020f642`)**: `/admin/courses` + `/admin/courses/[slug]` (permission-gated, `admin:courses:view/manage`): real list with search/status/sort/pagination, draft creation (unpublished, lessonless, order appended), publish/unpublish with confirmation, move up/down, DB-backed public catalog (`courses.published` + `order_index` admin-owned on re-seed), per-course health check (published-without-lessons, count drift, missing prerequisite/next, DB-only info, empty final project), full audit trail. Public catalog surfaces fall back to content files when the DB is unreadable (logged, never fakes publication).
- **Admin — Content Studio (this branch)**: lessons and exercises are real DB entities with `status` (`published` default, `draft` for WIP) — `drizzle-pg/0003_content_studio.sql` (+ legacy `drizzle/0005_content_studio.sql` for parity). `/admin/content` hub with live totals; `/admin/content/lessons` (+ `[courseSlug]/[lessonSlug]` editor) and `/admin/content/exercises` (+ `[slug]` editor): server-validated edit of every field (title, order, duration, markdown content, code examples incl. `outputPreview`/`previewHtml`, key points, stuck hints, mistakes-as-JSON, related-lesson links; exercises: description, language/level/difficulty, steps, starter code, hints), publish/unpublish with confirmation, and **automatic pre-change snapshots into `content_revisions`** (same transaction as the write + audit row) with one-click rollback (rollback itself snapshots first — always reversible). Public read paths (`/learn/…`, course detail, `/exercises`, `/lab`, server-side exercise validation) now read **published-only** DB projections tag-invalidated by mutations (`content-studio` tag), with a file fallback when the DB is unreadable. Embedded lesson exercises are read-only there as before (managed via the lesson editor).

### Placeholders (transparent, no fake data)
- `/admin/blog`, `/admin/reports`, `/admin/security`, `/admin/settings` — all render `<AdminPlaceholder>` describing exactly what is not built and what the next step is. They are NOT faking functionality. (`/admin/courses` and `/admin/content` are real as of this branch.)

### Not built at all (no code present)
Nova AI intelligence engine, Nova Blog + social features, project/portfolio/certificate ecosystem, expanded learning paths, WordPress integration, notifications, i18n beyond Persian, PWA/offline, isolated code-execution runner. **No `blog/`, `portfolio/`, `certificate/`, `nova-ai/`, `notifications/`, `i18n/`, `pwa/` routes exist.**

---

## 3. Database entities & key relationships (PostgreSQL, `src/db/schema.pg.ts`)

| Table | Key columns | Relationships |
|---|---|---|
| `users` | id (identity), name, email (unique), password_hash, **disabled_at** (nullable tstz; NULL = enabled), created_at | 1→N user_roles, enrollments, lesson_progress, submissions, quiz_attempts, submission_history, lesson_notes, lesson_bookmarks, audit_logs(→user_id) |
| `user_roles` | (user_id, role) unique | FK → users (cascade). **`role` is free text** (`learner|mentor|admin` today; future roles reserved). |
| `courses` | slug (unique), title, published, order_index, lesson_count, duration_minutes, runner_availability, prerequisite_course_slugs(JSON), next_course_slug, final_project(JSON) | 1→N lessons, exercises, enrollments |
| `lessons` | (course_id, slug) unique | FK → courses, lessons; referenced by quiz_attempts (set null) |
| `exercises` | slug (unique), lesson_id (nullable), starter_code, runner_available | FK → courses, lessons |
| `enrollments` | (user_id, course_id) unique | FKs → users, courses |
| `lesson_progress` | (user_id, lesson_id) unique | status `in_progress|completed`, completed_at |
| `submissions` | (user_id, exercise_id) unique | latest "solved" projection |
| `quiz_attempts` | (user_id, **client_key**) unique | idempotency per account; indexes on user+created, user+quiz |
| `submission_history` | append-only attempt log | |
| `lesson_notes` | (user_id, course_slug, lesson_slug) unique | |
| `lesson_bookmarks` | (user_id, course_slug, lesson_slug, kind) unique | kind `bookmark|favorite` |
| `audit_logs` | user_id, action, meta(JSON), created_at | actor only; never PII |
| `content_revisions` | id, entity_type (`lesson`\|`exercise`), entity_key (`course_slug/lesson_slug` or `slug`), snapshot(JSON), note, actor_id (FK users, set null), created_at | pre-change snapshots written in the same transaction as every admin content write; index `(entity_type, entity_key, created_at)` |

**Migrations:** `drizzle-pg/` = `0000_init` + `0001_quiz_attempts_client_key_per_user` + `0002_account_disabled_at` (additive, reversible; existing rows stay enabled) + `0003_content_studio` (`lessons.status`/`exercises.status` default `published`; new `content_revisions` table + `(entity_type, entity_key, created_at)` index). Legacy `drizzle/` = `0000_init`…`0005_content_studio` (kept in parity). `drizzle-kit check` is **clean** on both dialects. The legacy SQLite→Postgres import maps users explicitly, so it needs no change: imported rows get `disabled_at = NULL` (enabled); `status` defaults apply on insert.

**PostgreSQL parity contract:** `schema.pg.ts` is a 1:1 logical mirror of `schema.ts` (legacy) so the SQLite→Postgres import (`scripts/import-sqlite-to-postgres.ts`) is lossless and every repository query is a straight port. JSON is kept in `text` columns (byte-compatible; moving to `jsonb` is a separate behaviour-visible migration).

---

## 4. Authentication & RBAC model (verified)

**Auth:** Auth.js v5 Credentials + JWT. `auth.config.ts` (edge) verifies the token; `auth.ts` (node) adds the Credentials provider and derives the public origin from `x-forwarded-*` headers so sign-out clears the cookie the proxy issued. Cookie scheme (`__Secure` / `Secure`) is derived **once** from `AUTH_URL` in both edge and node runtimes so they cannot disagree.

**RBAC (`src/server/authz/`):**
- *Pure policy* (`permissions.ts`): `normalizeRoles` (lowercase/trim/dedupe, drops blanks), `isAdmin`, `can(roles, permission)`. Deny-by-default: only `admin` maps to `ADMIN_PERMISSIONS`; `learner`, `mentor`, and reserved future roles (`super_admin`, `content_manager`, `instructor`, `moderator`, `analyst`) grant **nothing**.
- *Session guard* (`session.ts`): `getAdminAccess()` takes **no role argument**. It resolves the account via `account.ts → getActiveAccount()` (session → user row from DB): a verified session whose account no longer exists is `unauthenticated`; a **disabled** account is `forbidden`; otherwise roles are read fresh from `user_roles` per request. `requireAdminAccess()` / `requireAdminPermission(perm)` unchanged for call sites.
- *Account guard* (`account.ts`): the shared "is this session's account usable?" check for non-admin surfaces too — `/api/progress*` (403 `account_disabled`), feature Server Actions (treated as guests), member pages `/dashboard` + `/profile` (server-gated, RTL disabled-notice).
- *User-management policy* (`user-management.ts`): only `mentor`/`admin` are assignable; `self_action` and `last_active_admin` denials; no-op grants report `changed:false` (no audit).

**First admin:** created manually by an operator via the review-only SQL in `docs/ADMIN.md` (never executed in the repo). There is **no self-service** path and **no public role-change API**.

**Audit:** `admin.user.role.grant|revoke`, `admin.user.denied`, `admin.access.denied`, plus the admin content actions `admin.course.create|publish|unpublish|move` and `admin.course.denied` (`020f642`) and `admin.lesson.create|update|publish|unpublish|rollback` / `admin.exercise.create|update|publish|unpublish|rollback` (Content Studio). All metas are non-sensitive (slugs, indexes, counts, change lists). `meta` carries only `actor` (in `user_id`), `targetUserId`, `role`, `operation`, `reason` — **never email/name/password** (covered by `tests/admin-users-repo.test.ts`).

---

## 5. Design-system conventions & RTL requirements

- **Tokens** in `src/app/design-system.css`: HSL custom properties for light + `[data-theme="dark"]`; radii, shadows, glass/header alphas. Dark mode is **data-attribute based**, not class-based.
- **RTL-first**: all spacing uses **logical properties** (`margin-inline`, `padding-inline-start`, `border-inline-start`, `text-align`/bidirectional `dir="rtl"` on document; code blocks force `dir="ltr"`). Do not reintroduce physical `margin-left/right` etc.
- **Fonts**: `var(--font-sans)` = Vazirmatn, `var(--font-mono)` = JetBrains Mono, both via `@fontsource` (committed, offline). `scripts/copy-fonts.mjs` copies them pre `dev`/`build`/`start`. Never add a Google Fonts `<link>`.
- **Accessibility**: focus-visible rings, skip-link, `prefers-reduced-motion` kills animations/transitions, coarse-pointer touch targets.
- **Premium feel**: glass header w/ backdrop-blur, gradient/raised surface cards, soft/depth shadows, responsive `page-container` (max 80rem), mobile drawer.
- Reusable UI primitives live in `src/components/ui` (`Card`, `Alert`, `ButtonLink`, …). Admin-specific components in `src/components/admin`.

---

## 6. Test commands & current baseline (run on this branch)

| Command | Result (audit run) |
|---|---|
| `npm run typecheck` (`tsc --noEmit`) | **PASS** |
| `npm run lint` (`eslint .`) | **PASS** |
| `npm test` (Vitest, embedded PGlite, 30 files) | **PASS — 292/292** (221 baseline + 29 account-lifecycle + 20 course-admin + 22 content-studio) |
| `npm run qa:content` | **PASS** (10 courses, 82 lessons, 164 exercises) |
| `npm run qa:quizzes` | **PASS** (10 courses, 82 quizzes, 296 questions) |
| `npm run qa:db` | **PASS** (migrate + idempotent seed + re-seed survival) |
| `npm run qa:db:pg` | **PASS** (same on PGlite) |
| `npx drizzle-kit check --config=drizzle.config.pg.ts` / `--config=drizzle.config.json` | **PASS** both dialects (no drift) |
| `npm run build` (Next 16 + Turbopack) | **PASS** (18 routes; no DB at build time) |
| `npm run e2e` (Playwright) | **BLOCKED in this sandbox** (browser binaries require the Playwright CDN, which is network-blocked here). CI installs chromium/firefox/webkit and runs 6 specs (`admin-access`, `admin-users`, `admin-courses`, `admin-content`, `flows`, `responsive`). Per PR #12/CI run 52308686201: Chromium/Firefox/WebKit all pass; `flows.spec.ts` (Monaco lab) is **intermittently flaky** and was not skipped. |

> E2E is reported **BLOCKED (not-run)**, not failed: the failure mode is the missing browser download in the restricted sandbox, not a code defect. It is covered by CI on every `arena/**` push.

**CI (`.github/workflows/ci.yml`):** `quality` (typecheck/lint/qa:content/qa:quizzes/build) + `e2e` (browser E2E on a disposable in-memory PGlite build) + `test-embedded` (Vitest) + `test-postgres` (Vitest against a Postgres 16 service container). Triggers on `main` and `arena/**`. `aiven-setup.yml` is `workflow_dispatch`-only (manual migrate/seed/status; never auto-runs).

---

## 7. Important technical debt & risks

1. **`better-sqlite3` needs a native build.** `npm ci` must compile it (node-gyp → downloads node headers). In a network-restricted environment without headers it fails unless installed with `--ignore-scripts`. The legacy import (`npm run db:import`) and `repositories.legacy-sqlite.test.ts` depend on the compiled binary (the latter `skipIf(!sqliteLoadable)` so it self-skips). **Runtime is unaffected** (PGlite is the test engine). Risk: the SQLite→Postgres **import has not been run against a live DB** and remains a documented rollback path only.
2. **`user_roles.role` is free text (no enum/CHECK).** A typo'd role is silently inert; adding a *privileged* future role requires a code mapping in `permissions.ts` (by design, deny-by-default). **Fine-grained RBAC** (`content_manager` ≠ `users` admin) has no data model yet.
3. ~~**No account status column.**~~ **Resolved (Stage 1.1).** `users.disabled_at` added; login/session enforce it. Remaining: **permanent account deletion** is still unimplemented (would need its own reviewed migration and cascading decisions), and disabled accounts keep valid JWTs until expiry — access is cut server-side on the next request, which is the intended design.
4. **No index on `user_roles(role)` alone.** Role-filtered admin lists use the existing `(user_id, role)` index via `EXISTS`. A dedicated role index needs its own reviewed migration (PR #11 note).
5. **CSP uses `unsafe-inline`** (script + style). Nonce-based CSP is the documented next hardening step (`next.config.ts`, `docs/SECURITY.md`).
6. **Flaky lab E2E** (`flows.spec.ts`, Monaco) — pre-existing, environment/timing related.
7. **Connected `supabase` app (this session) is unused in code** and the repo's live DB is Aiven PostgreSQL per `.env.example`/`docs/DATABASE.md`. **Do not wire Supabase as a second primary DB** — it would violate the single-primary-PostgreSQL constraint.
8. **No production data has ever been touched.** All migrations/seeds are local/CI only; first admin creation SQL is review-only and unexecuted.

---

## 8. Decisions future phases MUST preserve

- **Server-side RBAC only.** Role comes from the DB on every request; never from client input, query/body/header, or the JWT (which carries no role claim). Keep `authInterrupts: true`.
- **Repository-interface seam.** UI/actions/routes depend on `src/server/repositories/types.ts`; never import `pg`/`pglite`/`better-sqlite3` directly outside the repository layer.
- **Single primary database = PostgreSQL.** Keep Drizzle; keep PGlite for local/tests. Do **not** add a second primary DB or infra. Legacy SQLite + Prisma/MySQL stay reference/rollback only.
- **TL;SA via `DB_SSL`/`DB_SSL_CA`/`DB_SSL_REJECT_UNAUTHORIZED` only.** URL `sslmode` can *request* TLS but cannot disable verification or replace the SSL object (`stripSslParams`). Verification is ON unless the literal `"false"`.
- **Production needs `DATABASE_URL`.** No silent embedded fallback in production.
- **Audit log = non-sensitive meta only.** Never write email/name/password material to `audit_logs`.
- **Race-safe admin writes.** One transaction + `pg_advisory_xact_lock`; keep `self_action`/`last_active_admin` guards (the disable variant counts only **enabled** admins); audit both successes and denials inside the same transaction.
- **Account status is DB-fresh, never a token claim.** Every protected surface re-checks `users.disabled_at` per request (`getActiveAccount`). Keep `/api/admin/*` out of the edge proxy; keep `authInterrupts: true`.
- **Nonexistent account ⇒ unauthenticated.** A session whose user row is gone is no longer identity — do not resurrect the old forbidden mapping.
- **Local-first progress.** Guest→account merge must keep completion dates; snapshot cache must avoid re-parse on identical raw strings (the prior crash fix).
- **No fake functionality.** No fabricated success states, no placeholder analytics, no "real-looking" numbers. Placeholders (`AdminPlaceholder`) must state clearly what is absent.
- **RTL + offline-first design.** Logical-property spacing, `dir="rtl"` document, `dir="ltr"` for code, `@fontsource` fonts (no external font CDNs), premium glass/gradient aesthetic, light + dark.
- **Build must not query the DB at build time.** Keep all DB access request-time.
- **`/api/admin/*` stays out of the edge proxy** so it returns JSON 401/403, not an HTML redirect.

---

## 9. Open questions for the owner (none block Stage 0)

- Where will the **production** PostgreSQL live (Aiven vs Supabase)? Docs currently say Aiven (ams); the connected Supabase app is unused. Confirm before any deploy-related work.
- Should future RBAC support **fine-grained** roles (separate `admin:users` vs `admin:content`)? That needs a data-model decision + migration.
- Is there a preferred mechanism for **first-admin bootstrap** (seed script vs SQL), given it is currently manual SQL?
