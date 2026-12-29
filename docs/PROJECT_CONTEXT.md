# PROJECT CONTEXT — CodeNova

> **Final-readiness session (2026-12-29, branch `arena/4d3f50af-code-nova`, base
> `main` @ `cc1c003` = merge of PR #14):** audit + targeted completion pass.
> Baseline re-verified green before changes (typecheck, lint, 411 Vitest,
> qa:content/qa:quizzes/qa:db:pg, production build). Changes on this branch:
> (1) dependency hardening — `npm audit` 12→7 findings via targeted overrides
> (`postcss-selector-parser` 7.2.1, `mysql2` 3.27.0, `dompurify` 3.5.2); the
> remaining 7 are dev-only tooling (prisma reference config chain, drizzle-kit/
> esbuild) that never ship in the runtime bundle;
> (2) standard error boundaries (`src/app/error.tsx`, `global-error.tsx`) and
> SEO surfaces (`src/app/sitemap.ts` request-time with DB-optional fallback,
> `src/app/robots.ts`, `NEXT_PUBLIC_SITE_URL`);
> (3) profile account & security card (session expiry, honest stateless-JWT
> explanation, sign-out-from-this-device, links to notification prefs and
> project privacy);
> (4) **Content Studio full lifecycle** `draft → in_review → approved →
> published` with an explicit transition table enforced in the repository
> transaction and author/reviewer permission separation
> (`admin:content:review` added to the RBAC matrix; reviewer role = review tier
> only). Tests: **413/413 Vitest** (+2 lifecycle/tier-separation suites),
> typecheck/lint/build/QA all PASS; GitHub CI (4 jobs incl. Playwright
> Chromium/Firefox/WebKit on PR #15) green. No production changes of any kind.
> See `FINAL_READINESS_AUDIT.md` for the full report.

> **Status of this document:** Verified during the Stage 0 repository audit
> (2026-12-28) by reading the actual code, running the suite, and inspecting
> merged PRs #10 and #11. Where a claim is based on a doc, it is cross-checked
> against the implementation — and deviations are called out.
>
> **Branch:** `arena/96b70f60-code-nova` (PR #13) — Stage 0 docs, Stage 1.1
> account lifecycle, the Courses admin module (`020f642`), the Content
> Studio (lessons/exercises as DB entities with revisions) and **Phase 2 —
> admin completion**: the full RBAC matrix (`super_admin|admin|content_manager|
> writer|reviewer|instructor|moderator|analyst` + grant path), permission-aware
> admin nav, real `/admin/reports` (14-day aggregate trends + top courses),
> real `/admin/security` (audit-log viewer), real `/admin/settings` (new
> `site_settings` table — enforced registration gate + public announcement
> banner, super_admin-only audited writes) and data-driven user role management.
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
- **Admin — Phase 2 (this branch)**: full RBAC matrix replacing the single privileged `admin` role (`permissions.ts`): `super_admin` = all permissions + `admin:settings:manage` + `admin:roles:manage`; `admin` = full operational access (no settings/roles mutation); `content_manager` = courses+content+blog review; `writer` = blog post editing only; `reviewer` = blog review/publish only; `instructor` = read-only courses/content; `moderator` = blog report moderation only; `analyst` = aggregate stats + reports only. Deny-by-default unchanged (unknown roles grant nothing). **Granting/revoking the `admin` role requires the super-admin-only `admin:roles:manage`**; non-admin staff roles are assignable by `admin:users:manage` holders. `super_admin` itself is provisioned out-of-band (never from the panel). Admin nav is permission-aware (unpermitted items are not rendered; pages enforce the same checks server-side). `/admin/users/[id]` renders role toggles data-driven from `ASSIGNABLE_ROLES`. `/admin/reports` shows 14-day UTC daily trends (registrations/enrollments/completions) + top-5 courses by enrollment — all real `COUNT`/bucket queries, zero-filled days, PII-free, honest empty state. `/admin/security` shows a paginated, newest-first `audit_logs` viewer (action-prefix allowlist filter `^[a-z0-9._-]{1,64}$`, actor name resolved without email). `/admin/settings` stores real enforced settings in the new `site_settings` table (migration `drizzle-pg/0004_site_settings.sql`, legacy `drizzle/0006_site_settings.sql`): `site.registration.open` gates `/api/register` + the register server action (403/`closed`), `site.announcement.banner` renders a site-wide raw-text banner (React-escaped) when non-empty. Settings parse/validate before write, write atomically in one transaction with `pg_advisory_xact_lock` + an `admin.settings.update` audit row, and a no-op changes nothing (no write, no audit). Writes require `admin:settings:manage` (super_admin only); reads require `admin:settings:view`. Public reads expose only the two public keys and never fail the page (defaults on error). All settings changes are audited and the public cache is invalidated via the `site-settings` tag.
- **Admin — Phase 3 Nova Blog (this branch)**: `/admin/blog` is real (placeholder removed): live stat grid (draft/pending-review/published/hidden/open reports), FIFO review queue (publish → `pending_review→published` with `blog.post.publish` audit, reject → back to `draft` with `blog.post.reject`), all-posts list with search + status filter + pagination, and an open-reports queue (resolve with `blog.report.resolve` — optional «hide content» moderator-only action, dismiss with `blog.report.dismiss`) — every mutation in one transaction with an audit row; permission-gated by `admin:blog:view|review|moderate` exactly as the matrix defines. No permanent delete by design.
- **Public Nova Blog (this branch)**: `/blog` (tabs: latest / popular / for-you = followed authors with latest fallback — never presented as ML personalization), `/blog/[slug]` (published-only for guests; `hidden`/`pending` visible only to author/staff; per-post unique title/description; ReactMarkdown — raw HTML never rendered), `/blog/author/[username]` (public profile + follow/unfollow), `/blog/new` + `/blog/edit/[id]` (composer; server-validated title/excerpt/body limits; submit-for-review flow — writers can never self-publish), `/blog/me` (own posts with statuses/counts), `/blog/author/[username]`, `/notifications` (list + bulk mark-read; unread badge via `GET /api/notifications/unread-count`). Blog data lives in `blog_profiles`/`blog_posts`/`blog_post_likes`/`blog_follows`/`blog_comments`/`blog_reports` + generic `notifications` (migration `drizzle-pg/0005_blog.sql`, legacy `drizzle/0007_blog.sql`); legacy SQLite driver throws `RepositoryUnsupportedError` for blog (same pattern as Content Studio). Likes/follows/comments/reports/post-creation are per-user rate-limited (`src/lib/rate-limit.ts`). Optimistic UI only for like/follow; counts are denormalized but maintained in the same transaction as the write. Notifications are written for: post liked, post commented, comment reply, post published/rejected, report resolved.
- **Nova AI — Phase C (this branch, `4e3a602`)**: central capability-based AI subsystem (`src/server/ai/`): tutor (lesson-grounded answers + staged hints that never leak exercise answers), code (explain/error-analysis/review/optimize/example/algorithm over a curated Persian knowledge base), path (explainable next-step/project/weak-topic recommendations), quiz (deterministic grounded question generation — marked `needsReview`, answer keys stripped before reaching the client and regenerated server-side on explain so client flags are never trusted), insights (honest analytics from real progress/quiz data only; insufficient data is reported, never invented), feedback (categorize/sentiment/cluster with PII masking before processing). One provider seam (`provider.ts`): the internal rule engine is the default and the product never claims an external model; an OpenAI-compatible external provider activates ONLY when `NOVA_AI_PROVIDER` + `NOVA_AI_API_KEY` (+ base URL for generic) are set, with secret redaction both ways and internal fallback. Safety guard blocks prompt injection and redacts secrets/PII; per-user per-minute + daily quotas (`usage.ts`); every served request is audit-logged with metadata only (intent/model/token estimates — never message content). Entry points: `POST/GET /api/nova` (authenticated + enabled-account guard; `feedback.*` additionally requires `admin:feedback:view` — analyst/content_manager/admin) and the `NovaPanel` on lesson pages. Service grounds context server-side (published-lesson repository + real progress/quiz/profile); client-supplied slugs are hints, never facts. Covered by `tests/nova-ai.test.ts` (26 tests).
- **Projects, Portfolio & Certificates — Phase D (this branch, `66b0598`)**: migration `drizzle-pg/0007_projects_certificates.sql` adds `projects`, `project_milestones`, `certificates` (28 tables total). Owner-scoped `ProjectRepository`/`CertificateRepository` (PostgreSQL; legacy SQLite stubbed unsupported like blog). Service validates all input at the boundary (https-only repo URLs, enums, catalog-checked course links); ownership enforced in service AND repository. UI: `/projects` (create, milestones, status, private↔public), `/projects/[id]` (owner or public view), `/portfolio` (public-only listing). Certificates issue ONLY when every catalog lesson of the course is really completed (server-checked against the progress snapshot; idempotent per user+course), with a unique verification code + QR (`qrcode`), a public `/certificates/verify/[code]` page (valid/revoked/not-found, learner name only — never email), print-to-PDF, and an explicit disclosure that CodeNova certificates are internal platform credentials, not externally accredited degrees. Covered by `tests/projects-certificates.test.ts` (4 integration tests on PGlite).
- **PWA offline — Phase G (this branch, `2cdb68d`)**: `public/sw.js` v2 keeps the v1 push handlers and adds conservative offline support: public pages (home/courses/lessons/public blog/portfolio/certificate verify) are network-first with bounded (80-entry) last-visited copies **only when the origin marks them storable** (deep-audit fix: `no-store`/`private` responses — which is how Next.js serves its personalized dynamic pages — are never persisted, since a cached shell would leak the previous user's header identity on a shared browser profile; cache version bumped to v3 to purge earlier entries); static assets cache-first under the same rule; `/api/*` and every account/admin surface (dashboard, profile, admin, projects, certificates list, auth, blog editor) are NEVER cached or served from cache. Static `/offline` page precached at install. SW registered globally in production only (`ServiceWorkerRegister`); `ProgressSync` retries the server sync on the browser `online` event so progress made offline is pushed when connectivity returns. Covered by `tests/pwa-service-worker.test.ts` (executes sw.js in a vm sandbox with mocked CacheStorage/fetch).
- **Learning intelligence (this branch, Phase 4)**: `/onboarding` (optional, skippable 4-step wizard with deterministic 12-question placement check — server-side exact-match scoring, ≤4 beginner / ≤8 intermediate / else advanced; the learner always confirms the final level; goals ≤6 and interests ≤6 from a fixed Persian vocab — unknown keys are dropped server-side; weeklyMinutes 15–10080; `activePath` validated against the curated path registry), `/path` (deterministic, explainable path engine — curated registry of 4 Persian paths in `src/lib/learning-shared.ts`; state per course = completed/skipped/in_progress/available/locked derived only from `lesson_progress` + explicit «این را بلدم» skips; skipping satisfies prerequisites but NEVER grants XP/completion; goals/interests/profile are private — no admin surface; delete = hard-delete of the profile row, progress untouched), public `/search` (server-rendered PostgreSQL FTS with `normalize_search_text()` Persian/Arabic-aware normalization — Arabic letter forms/diacritics/tatwil folded, ZWNJ→space, Persian/Arabic-Indic digits→ASCII; published-only entities: courses, published lessons, course final projects, published blog posts, blog author profiles; learning paths matched code-side), notification completeness (`/notifications` with per-category in-app + Web Push toggles — in-app rows absent = ON, push rows absent = OFF; `security` category not storable and locked-on; `subscribeToPush`/`unsubscribeFromPush` server actions validate https/≤2048-char endpoint and ≤512-char keys; dispatch is a silent no-op without VAPID keys — UI discloses the missing config; push subscribe/unsubscribe registers `/sw.js` and falls back gracefully), dashboard integration (onboarding banner + next-step card, both best-effort). Data: `learning_profiles`, `notification_preferences`, `push_subscriptions` (migration `drizzle-pg/0006_learning.sql`, legacy `drizzle/0008_learning.sql`; PG-only FTS function/indexes — SQLite throws for Phase 4 repos). Sidebar of scope limits: search covers only published public content; Web Push delivery still needs VAPID keys to actually arrive; no AI path recommendations (engine is deterministic + explainable by design).
- **Admin — Content Studio (this branch)**: lessons and exercises are real DB entities with `status` (`published` default, `draft` for WIP) — `drizzle-pg/0003_content_studio.sql` (+ legacy `drizzle/0005_content_studio.sql` for parity). `/admin/content` hub with live totals; `/admin/content/lessons` (+ `[courseSlug]/[lessonSlug]` editor) and `/admin/content/exercises` (+ `[slug]` editor): server-validated edit of every field (title, order, duration, markdown content, code examples incl. `outputPreview`/`previewHtml`, key points, stuck hints, mistakes-as-JSON, related-lesson links; exercises: description, language/level/difficulty, steps, starter code, hints), publish/unpublish with confirmation, and **automatic pre-change snapshots into `content_revisions`** (same transaction as the write + audit row) with one-click rollback (rollback itself snapshots first — always reversible). Public read paths (`/learn/…`, course detail, `/exercises`, `/lab`, server-side exercise validation) now read **published-only** DB projections tag-invalidated by mutations (`content-studio` tag), with a file fallback when the DB is unreadable. Embedded lesson exercises are read-only there as before (managed via the lesson editor).

### Placeholders (transparent, no fake data)
- None remaining in `/admin` — all modules are real as of this branch (`/admin/blog` included).

### Not built at all (no code present)
Nova AI intelligence engine, project/portfolio/certificate ecosystem, expanded learning paths, WordPress integration, notifications PWA/push, i18n beyond Persian, PWA/offline, isolated code-execution runner. **Blog/social: done (this branch).** **Learning intelligence (Phase 4): done (this branch)** — `/onboarding`, `/path`, `/search`, notification prefs + Web Push (needs VAPID in production). **No `portfolio/`, `certificate/`, `nova-ai/`, `i18n/`, offline `pwa/` routes exist** (`public/manifest.webmanifest` + `public/sw.js` cover installability/push only).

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
| `site_settings` | id (uuid, `gen_random_uuid()`), key (unique), value (JSON text), updated_by (FK users, set null), updated_at | key/value site configuration actually read by the app; writes are super_admin-only + audited (`admin.settings.update`) |

**Migrations:** `drizzle-pg/` = `0000_init` + `0001_quiz_attempts_client_key_per_user` + `0002_account_disabled_at` + `0003_content_studio` + `0004_site_settings` (`site_settings` table, `site_settings_key_idx` unique index, `audit_logs_created_at_idx` for the security viewer). Legacy `drizzle/` = `0000_init`…`0006_site_settings` (kept in parity). `audit_logs` gained a `(created_at)` index for the paginated viewer. `drizzle-kit check` is **clean** on both dialects. The legacy SQLite→Postgres import maps users explicitly, so it needs no change: imported rows get `disabled_at = NULL` (enabled); `status` defaults apply on insert.

**PostgreSQL parity contract:** `schema.pg.ts` is a 1:1 logical mirror of `schema.ts` (legacy) so the SQLite→Postgres import (`scripts/import-sqlite-to-postgres.ts`) is lossless and every repository query is a straight port. JSON is kept in `text` columns (byte-compatible; moving to `jsonb` is a separate behaviour-visible migration).

---

## 4. Authentication & RBAC model (verified)

**Auth:** Auth.js v5 Credentials + JWT. `auth.config.ts` (edge) verifies the token; `auth.ts` (node) adds the Credentials provider and derives the public origin from `x-forwarded-*` headers so sign-out clears the cookie the proxy issued. Cookie scheme (`__Secure` / `Secure`) is derived **once** from `AUTH_URL` in both edge and node runtimes so they cannot disagree.

**RBAC (`src/server/authz/`):**
- *Pure policy* (`permissions.ts`): `normalizeRoles` (lowercase/trim/dedupe, drops blanks), `isAdmin` (true for `admin` and `super_admin`), `isSuperAdmin`, `can(roles, permission)`, `permissionsForRoles`. Deny-by-default; role→permission matrix lives in code (no DB permissions table): `learner`, `mentor` and any unknown role grant **nothing**; every staff role maps to the least privilege its job needs (see `docs/ADMIN.md` for the matrix). `super_admin` is the only role with `admin:settings:manage` + `admin:roles:manage`.
- *Session guard* (`session.ts`): `getAdminAccess()` takes **no role argument**. It resolves the account via `account.ts → getActiveAccount()` (session → user row from DB): a verified session whose account no longer exists is `unauthenticated`; a **disabled** account is `forbidden`; otherwise roles are read fresh from `user_roles` per request. `requireAdminAccess()` / `requireAdminPermission(perm)` unchanged for call sites.
- *Account guard* (`account.ts`): the shared "is this session's account usable?" check for non-admin surfaces too — `/api/progress*` (403 `account_disabled`), feature Server Actions (treated as guests), member pages `/dashboard` + `/profile` (server-gated, RTL disabled-notice).
- *User-management policy* (`user-management.ts`): assignable from the panel = `mentor`, `admin`, `content_manager`, `writer`, `reviewer`, `instructor`, `moderator`, `analyst` (**`super_admin` is never assignable from the panel** — it is provisioned manually like the first admin). `self_action` and `last_active_admin` denials unchanged; no-op grants report `changed:false` (no audit). Grant/revoke of the `admin` role additionally requires the super-admin-only `admin:roles:manage` (enforced in `changeUserRole`, reflected in the UI).

**First admin:** created manually by an operator via the review-only SQL in `docs/ADMIN.md` (never executed in the repo). There is **no self-service** path and **no public role-change API**.

**Audit:** `admin.user.role.grant|revoke`, `admin.user.denied`, `admin.access.denied`, `admin.settings.update` (keys only, never values), plus the admin content actions `admin.course.create|publish|unpublish|move` and `admin.course.denied` (`020f642`) and `admin.lesson.create|update|publish|unpublish|rollback` / `admin.exercise.create|update|publish|unpublish|rollback` (Content Studio). All metas are non-sensitive (slugs, indexes, counts, change lists). `meta` carries only `actor` (in `user_id`), `targetUserId`, `role`, `operation`, `reason` — **never email/name/password** (covered by `tests/admin-users-repo.test.ts`).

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
| `npm test` (Vitest, embedded PGlite, 39 files) | **PASS — 404/404** (2026-12-28 session: 369 baseline + 26 Nova AI + 4 projects/certificates + 5 PWA service-worker) |
| `npm run qa:content` | **PASS** (10 courses, 82 lessons, 164 exercises) |
| `npm run qa:quizzes` | **PASS** (10 courses, 82 quizzes, 296 questions) |
| `npm run qa:db` | **PASS** (migrate + idempotent seed + re-seed survival) |
| `npm run qa:db:pg` | **PASS** (same on PGlite) |
| `npx drizzle-kit check --config=drizzle.config.pg.ts` / `--config=drizzle.config.json` | **PASS** both dialects (no drift) |
| `npm run build` (Next 16 + Turbopack) | **PASS** (no DB at build time) |
| `npm run e2e` (Playwright) | **BLOCKED / KNOWN CI LIMITATION — do not treat as a gate (owner directive 2026-12-28).** The sandbox cannot download Playwright browsers, so E2E is verified only in CI. CI on this branch: PostgreSQL ✓, PGlite ✓, Typecheck·Lint·Build ✓ on every push; the E2E job fails (run 52359384357, job 161947098842) and the `17bc0e3` re-check (run 52361070548, job 161952894960) was left in_progress and is no longer tracked, per the directive. Three commits on this branch attempted E2E fixes derived from CI annotations (`7b8e209` desktop-table scoping; `88306b7` create-form ids + `role="status"` scoping; `17bc0e3` sign in to `/admin/content/lessons`) — **unverified, do not re-chase**. A Firefox `admin-access.spec.ts:33` registration flake is also known. **E2E is never weakened to force green, is never reported PASS without an actual run, and does not block any phase.** |

> E2E status: **BLOCKED / inconclusive in CI**, explicitly not a release gate and not evidence of product defects. All other checks (typecheck, lint, Vitest on PGlite + Postgres service, `qa:*`, production build) are green and are the quality bar for each phase.

**CI (`.github/workflows/ci.yml`):** `quality` (typecheck/lint/qa:content/qa:quizzes/build) + `e2e` (browser E2E on a disposable in-memory PGlite build) + `test-embedded` (Vitest) + `test-postgres` (Vitest against a Postgres 16 service container). Triggers on `main` and `arena/**`. `aiven-setup.yml` is `workflow_dispatch`-only (manual migrate/seed/status; never auto-runs).

---

## 7. Important technical debt & risks

1. **`better-sqlite3` needs a native build.** `npm ci` must compile it (node-gyp → downloads node headers). In a network-restricted environment without headers it fails unless installed with `--ignore-scripts`. The legacy import (`npm run db:import`) and `repositories.legacy-sqlite.test.ts` depend on the compiled binary (the latter `skipIf(!sqliteLoadable)` so it self-skips). **Runtime is unaffected** (PGlite is the test engine). Risk: the SQLite→Postgres **import has not been run against a live DB** and remains a documented rollback path only.
2. **`user_roles.role` is free text (no enum/CHECK).** A typo'd role is silently inert; adding a *privileged* role requires a code mapping in `permissions.ts` (by design, deny-by-default). **Fine-grained RBAC now exists as a code-mapped matrix** (see `docs/ADMIN.md`); a DB permissions table was deliberately rejected to avoid a second source of truth. Dedicated `user_roles(role)` index is still intentionally absent (small tables; `EXISTS` via `(user_id, role)` unique index).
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
- **Race-safe admin writes.** One transaction + `pg_advisory_xact_lock`; keep `self_action`/`last_active_admin` guards (the disable variant counts only **enabled** admins); audit both successes and denials inside the same transaction. Settings writes follow the same rule and a no-op is never audited.
- **The `admin` role is the one panel-visible privilege-escalation path:** grant/revoke of `admin` requires the super-admin-only `admin:roles:manage`; `super_admin` is never assignable from the panel.
- **Settings that are rendered or enforced are real and enforced** (registration gate, announcement banner). Anything added to `site_settings` must take effect in code and be audited; no decorative settings.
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
- ~~Should future RBAC support fine-grained roles?~~ **Resolved (2026-12-28):** implemented as a code-mapped matrix (`permissions.ts`) — no migration, deny-by-default, least privilege per staff role; the `admin` role grant path is super_admin-only.
- Is there a preferred mechanism for **first-admin bootstrap** (seed script vs SQL), given it is currently manual SQL?
