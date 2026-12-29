# DEVELOPMENT ROADMAP — CodeNova

> **Final-readiness session 2026-12-29 (branch `arena/4d3f50af-code-nova`,
> base `main` @ `cc1c003`, PR #15):** audit + completion pass — dependency
> audit fixes (12→7, remainder dev-only), error/404-500 boundaries, sitemap +
> robots, account-security profile card, and the **Content Studio
> Draft→Review→Approved→Published lifecycle with author/reviewer tier
> separation** (`admin:content:review`). 413/413 Vitest, typecheck, lint,
> qa:content/qa:quizzes/qa:db:pg, production build all PASS locally; GitHub CI
> (incl. real Playwright Chromium/Firefox/WebKit) green. Full report:
> `FINAL_READINESS_AUDIT.md`.

> **Session update 2026-12-28 (branch `arena/060e2852-code-nova`, base `main` @ `4429662`):** Phase A baseline re-verified (typecheck/lint/full Vitest green before changes); **Phase C Nova AI** implemented (`4e3a602` — internal engines tutor/code/path/quiz/insights/feedback behind one provider seam, injection guard, secret redaction, quotas, `/api/nova`, lesson NovaPanel); **Phase D** projects/portfolio/certificates implemented (`66b0598` — migration 0007, owner-scoped repositories, completion-gated verified certificates with QR); **Phase G (partial)** PWA offline implemented (`2cdb68d` — privacy-safe sw.js v2, /offline, production SW registration, online-resync). Full suite: **404/404 Vitest**, typecheck, lint, `qa:content`, `qa:quizzes`, `drizzle-kit check`, production build all PASS. Remaining by design/limitation: external LLM providers stay disabled until an operator sets keyed env vars (internal engine is the honest default); server-side code runners for non-browser languages still need isolated-runner infrastructure (browser srcdoc lab is unaffected); full `/fa`–`/en` i18n routing is NOT yet implemented (Persian RTL remains the single locale); Playwright E2E remains blocked in this sandbox (owner directive: not a gate, never weakened).
>
> **Audited baseline:** 2026-12-28. Branch `arena/96b70f60-code-nova`
> (PR #13) — Stage 0 docs + Stage 1.1 account lifecycle + Courses module
> (`020f642`) + Content Studio + **Phase 2 admin completion** (RBAC matrix,
> reports, security/audit viewer, enforced settings) + **Phase 3 Nova Blog**
> (public feed/article/author, compose, notifications, admin moderation
> console). All green checks:
> typecheck, lint, **336** Vitest tests, `qa:content`, `qa:quizzes`, `qa:db`,
> `qa:db:pg`, `drizzle-kit check`, production build.
> **Playwright E2E = KNOWN CI LIMITATION (owner directive 2026-12-28):** not a
> gate, not weakened, never reported PASS without a real run. See
> `docs/PROJECT_CONTEXT.md` §6 for the exact CI state and the stop order.
>
> **Hard constraints (preserved across all phases):** work must not deploy or
> modify Render; no production migrations/seeds/SQL/data access; no second
> primary database; keep the Persian RTL-first premium design system; no fake
> success states or fabricated analytics; avoid unnecessary deps/rewrites.
> Implementation work lands on the session branch and goes to `main` via PR.

---

## Phase 1 — Complete & harden the admin system
**Goal:** turn the audited admin foundation (PR #10 + #11) into a complete, production-grade control plane.

1. **Real module pages** behind the existing `AdminPlaceholder`s:
   - ~~`/admin/courses`~~ ✅ **Done (this branch, `020f642`)** — real list/detail (search/status/sort/pagination), draft creation, publish/unpublish, reorder, health check, DB-backed public catalog with file fallback, audited Server Actions.
   - ~~`/admin/content`~~ ✅ **Done (this branch)** — Content Studio: lessons/exercises as DB entities (`lessons.status`/`exercises.status`, default `published`), server-validated editors, publish/unpublish, **automatic pre-change snapshots into `content_revisions`** with one-click reversible rollback, published-only public projections with file fallback.
   - ~~`/admin/reports`~~ ✅ **Done (Phase 2)** — 14-day UTC daily trends (registrations/enrollments/completions), top-5 courses by enrollment, zero-filled days, PII-free, no fabricated numbers.
   - ~~`/admin/security`~~ ✅ **Done (Phase 2)** — paginated, newest-first `audit_logs` viewer; action-prefix allowlist filter; actor resolved without email; honest note that stateless JWT sessions cannot be listed/revoked individually (account disable is immediate).
   - ~~`/admin/settings`~~ ✅ **Done (Phase 2, stronger than planned)** — not a read-only health summary: real enforced settings in `site_settings` (`site.registration.open` gates registration; `site.announcement.banner` renders site-wide), super_admin-only writes, atomic + audited, no-op = no write, no audit. All writes require `admin:settings:manage`.
2. ~~**Account lifecycle**~~ ✅ **Done (Stage 1.1):** reviewed migration `drizzle-pg/0002_account_disabled_at.sql` adds nullable `users.disabled_at` (NULL = enabled); login and every server-side account check reject disabled accounts; admin **disable/enable** UI with confirmation, race-safe writes (advisory lock), `self_action` + `last_active_admin` guards and audit rows. **Still deferred:** permanent account deletion (own review).
3. ~~**RBAC hardening**~~ ✅ **Done (Phase 2)** — full staff matrix in code (`permissions.ts`, deny-by-default, least privilege): `super_admin` (all + settings/roles mutation), `admin` (full operational), `content_manager` (courses/content/blog review), `writer` (blog edit), `reviewer` (blog publish queue), `instructor` (read-only), `moderator` (blog moderation), `analyst` (aggregate stats/reports). Grant/revoke of the `admin` role requires super-admin-only `admin:roles:manage`; `super_admin` is provisioned out-of-band only; non-admin staff roles are panel-assignable. Dedicated `user_roles(role)` index intentionally not added (small tables).
4. **First-admin bootstrap**: choose seed-script vs reviewed SQL; keep it non-destructive and idempotent.
5. **E2E coverage** — **STOPPED per owner directive (2026-12-28).** E2E remains a known CI limitation (see header). `e2e/admin-courses.spec.ts`, `e2e/admin-content.spec.ts` exist with three unverified annotation-derived fixes (`7b8e209`, `88306b7`, `17bc0e3`); do not re-diagnose or chase further fixes; do not mark E2E PASS; it is not a blocker for any phase. Extend E2E only if the owner lifts this directive.
6. **Hardening**: nonce-based CSP (remove `unsafe-inline`), and verify audit-log retention/rotation.

**Exit criteria:** every admin nav item is real (✅ after Phase 3 — no placeholder remains); account lifecycle works (✅ done); full RBAC audit trail (✅ done); ~~E2E green on CI~~ **removed as a gate (owner directive): E2E is a known limitation, not a release criterion.**

---

## Phase 2 — Nova AI internal intelligence engine
**Goal:** an internal, server-side "Nova AI" engine that augments learning (hints, explanations, mistake analysis, personalized paths) — **no external/paid customer-facing chatbot required unless owner decides**.

1. **Engine core** (`src/server/services/nova/`): pure, testable modules — hint generation, explanation synthesis, mistake classification, difficulty estimation — backed by the existing content + progress data.
2. **Guardrails & safety**: allowlisted inputs, no arbitrary code/SQL execution, output sanitization (reuse `src/features/lab/srcdoc.ts` escaping discipline), audit of any model calls.
3. **Integration points**: lesson "explain this" and "why it matters" enrichment; quiz post-mortem explanations; lab error → guided fix suggestions; adaptive next-lesson recommendation.
4. **Data flow**: read-only against repositories; **never** write PII to external providers; keep all PII in PostgreSQL. No new primary DB.
5. **Tests**: unit tests for each module + integration tests with a stubbed provider so the suite never needs network/credentials.

**Exit criteria:** Nova modules are unit-tested and wired behind existing pages; clearly labeled as assistive (no fake "grading"); no PII leaves PostgreSQL.

---

## Phase 3 — Nova Blog & social features ✅ **Done (2026-12-28, on PR #13)**
**Goal:** a real Nova Blog plus lightweight social layers on top of the existing user base.

Implemented (single primary PostgreSQL; legacy SQLite throws `RepositoryUnsupportedError` for blog, same pattern as the content studio):

1. **Blog data model** (`drizzle-pg/0005_blog.sql`, legacy `drizzle/0007_blog.sql`): `blog_profiles`, `blog_posts`, `blog_post_likes`, `blog_follows`, `blog_comments` (self-FK `parent_id`, one reply level enforced by the UI), `blog_reports` (post/comment, incl. `is_appeal`), `notifications` (generic, in-app). Author = existing `users`; author display identity = `blog_profiles` (unique `username`).
2. **Admin blog management** at `/admin/blog` (placeholder removed): live stats (draft/pending/published/hidden/open reports), FIFO review queue, publish (audited `blog.post.publish`), reject-to-draft (`blog.post.reject`), hide (`blog.post.hide`, moderator-only), all-posts list with search/status/pagination, and a report queue with «مخفی‌کردن محتوا» (`blog.report.resolve`) / «رد گزارش» (`blog.report.dismiss`) — every action behind the exact `admin:blog:review|moderate` permission and audited in the same transaction.
3. **Public blog**: `/blog` (feeds latest/popular/foryou — for-you = followed authors, with an honest latest fallback; nothing is presented as a personalized ML ranking), `/blog/[slug]` (published-only for guests; author/staff preview otherwise; per-post title/description metadata, ReactMarkdown — no raw HTML), `/blog/author/[username]` (follow/unfollow, follower counts), `/blog/new` + `/blog/edit/[id]` (composer, draft/submit), `/blog/me` (profile: unique username `^[a-z0-9_]{3,32}$`, display name, bio), `/notifications` (in-app list + mark-all-read) + header bell fed by `/api/notifications/unread-count`.
4. **Social rules**: likes/comments/follows/reports are rate-limited per user (`src/lib/rate-limit.ts`, BLOG_ACTION_LIMIT/BLOG_POST_LIMIT); comment replies notify both the post author and the parent comment author; publish/reject/comment/like/follow write notifications; denormalized `like_count`/`comment_count` maintained in the same transaction as the write. Review flow `draft → pending_review → published` — writers can never publish; `hidden` is the safe removal path; permanent deletion is deliberately not offered.
5. **Tests**: `tests/blog.test.ts` (21 integration tests on PGlite: lifecycle, visibility rules, feed ordering, like/follow/comment/notification consistency, report resolution + audit, permission gates, rate limiting). Blog tables covered by `tests/postgres-migrations.test.ts` (22 tables).

**Not built (deliberate):** tags/categories, RSS, bookmarks, search-in-blog (tracked under global search), scheduled publish, edit history for posts (revisions exist only for course content), DMs/groups/chat (explicitly out of scope), PWA badge push. **Exit criteria met:** admin CRUD-complete (moderation, not hard delete), public RTL readable, social actions rate-limited and moderated, all audited.

---

## Phase 4 — Project ecosystem, portfolio & certificates
**Goal:** let learners build, showcase, and certify.

1. **Projects/portfolio data model** (migration): `projects`, `project_members`, `portfolio_items` linked to `users`.
2. **Portfolio pages** (`/portfolio`, `/portfolio/[user]`) with the design system.
3. **Certificates**: completion criteria over `lesson_progress`/`quiz_attempts`/`submissions`; certificate generation (server-side, tamper-evident token or signed record) — **no fake "issued" states**.
4. **Admin** management under `/admin` (courses/content already, plus certificates issuance review).
5. **Tests**: completion-aggregation logic + certificate generation are pure and unit-tested.

**Exit criteria:** learners can publish a portfolio and earn real, verifiable certificates derived from actual progress.

---

## Phase 5 — Expand learning content & paths (incl. WordPress)
**Goal:** deeper curriculum and structured, multi-course learning paths; optional WordPress ingestion.

1. **Learning paths** data model + UI: ordered course tracks, prerequisites already partially modeled (`courses.prerequisite_course_slugs`, `next_course_slug`).
2. **Content expansion**: additional courses/lessons/exercises; keep `qa:content` + `qa:quizzes` as the gate for every addition.
3. **WordPress integration** (decision needed): if adopted, build a **read-only importer** into `src/content`/DB via the repository layer — never a second live DB; schedule/manual, idempotent, PII-free.
4. **Lab runner hardening**: progress toward an isolated code-execution architecture (documented as out-of-scope in `docs/PRODUCT.md`); keep the simple heuristic checker as the safe default until isolation is proven.

**Exit criteria:** paths are navigable; new content passes QA; any WordPress import is one-way, idempotent, and PII-free.

---

## Phase 6 — Notifications, i18n, PWA & offline
**Goal:** engagement + reach + installability, preserving RTL-first quality.

1. **Notifications** (migration: `notifications`): in-app + (optional) email; server-generated, rate-limited; respect roles/audience.
2. **i18n**: formalize the language abstraction (currently Persian-only) with a routing/locale strategy; keep RTL as the default and verify LTR locales don't break logical-property layout.
3. **PWA/offline**: service worker, manifest, offline cache of visited lessons/lab drafts (drafts already in `src/features/lab/draft-storage.ts`); never cache admin/sensitive data.
4. **Tests**: notification delivery rules, SW cache policies, i18n fallback behavior.

**Exit criteria:** notifications work; at least a second locale or a clean i18n harness exists; the app is installable and degrades gracefully offline.

---

## Phase 7 — Final integration, security & QA
**Goal:** ship-readiness without deploying.

1. **Integration**: end-to-end flows across admin → content → learning → blog → portfolio/certs → notifications.
2. **Security pass**: full CSP (nonce), dependency audit, authz regression across every new route/action, audit-log completeness review, rate-limit coverage.
3. **Quality gate**: typecheck + lint + full Vitest + `qa:*` + `drizzle-kit check` + build + Playwright (chromium/firefox/webkit) all green; fix the known `flows.spec.ts` flake.
4. **Docs**: ensure `PROJECT_CONTEXT`, `DEVELOPMENT_ROADMAP`, `ADMIN`, `SECURITY`, `DATABASE`, `DEPLOYMENT` reflect the final state.
5. **Deployment readiness (owner-gated)**: only after the owner re-enables Render Auto Deploy and provides the live `DATABASE_URL` + `DB_SSL_CA`, run `db:migrate` → `db:seed` → `db:status` via the manual `aiven-setup.yml` workflow. **Not performed in this stage.**

---

## Sequencing principles
- Each phase ends on **green checks** before the next begins.
- New DB needs ⇒ **migration + `drizzle-kit check` + idempotent seed/update** + repository-layer access (never direct driver in UI/actions).
- Every privileged action re-uses the **server-side RBAC + audit** pattern proven in PR #11.
- No feature ships with **fake success/analytics**; placeholders stay honest.
- The **single primary PostgreSQL** (Aiven per current docs) is preserved; Supabase (connected app) remains unused unless the owner reassigns the production DB.

---

## Master scope — owner directive (2026-12-28) and status

The owner mandated completion of the full product roadmap autonomously, staged in cohesive phases on PR #13 (never merged by the agent). Status below is the honest state at the time of writing; each unchecked item is a future stage, not a hidden shortcut.

| # | Module | Status |
|---|---|---|
| 1 | Courses + Content Studio (draft/review/publish, revisions/rollback, block content model) | Partially done — courses/content CRUD + snapshots + rollback + published-only projections done; **scheduled publish, autosave, block content model (text/heading/image/code/table/callout/quote/exercise/quiz/file) pending** |
| 2 | Admin panel: users/courses/content/Nova Blog/reports/security/settings | Users ✅ · courses ✅ · content ✅ · reports ✅ · security ✅ · settings ✅ · **Nova Blog ✅** |
| 3 | RBAC: Super Admin/Admin/Content Manager/Writer/Reviewer/Instructor/Moderator/Analyst, deny-by-default, audited sensitive ops | ✅ Done (2026-12-28) — code-mapped matrix + super_admin-only `admin` grant path |
| 4 | Analytics: aggregate dashboard (users, enrollments, completion, quizzes, social, content performance, system health); no unnecessary PII | Partially done — overview dashboard + /admin/reports (14-day trends, top courses) ✅; quiz/content-performance/system-health depth pending |
| 5 | Nova Blog: profiles, follow/unfollow, For You/Latest/Popular feeds, posts, likes, threaded comments, content reports, notifications (no DMs/groups/chat) | ✅ Done (2026-12-28) — see Phase 3 section; in-app notifications only (PWA push tracked under #12) |
| 6 | Global search: courses/lessons/paths/posts/projects/users, type/level/date/popularity filters; PostgreSQL FTS + Persian normalization only | ⏳ Pending |
| 7 | Learning intelligence: optional onboarding, skill profile, placement test, learning paths, prerequisites, skip-known, progress analytics | ⏳ Pending (prerequisite model exists on `courses`) |
| 8 | Nova AI: Tutor/Code/Path/Quiz/Insights/Feedback — local rule-based engine first, extension seam for a secure provider, stepwise guidance (never instant answers) | ⏳ Pending |
| 9 | Projects: milestones, rubrics, progress saving, evaluation; public portfolio with privacy control; GitHub connection later | ⏳ Pending |
| 10 | Certificates: unique id, date, QR, validation page, PDF; no official-accreditation claims | ⏳ Pending |
| 11 | Gamification: XP, badges, challenges, streaks — learning-centered | Partially done — streak/stats/achievements exist (`src/features/gamification`); challenges/XP depth pending |
| 12 | Notifications: in-app + PWA, categories, settings, bulk mark-read, quiet hours, independent security notice | Partially done — in-app notifications + unread badge + /notifications page with bulk mark-read (Phase 3) ✅; PWA push, per-category settings, quiet hours, security channel pending |
| 13 | PWA/offline: installable, limited offline cache of chosen lessons, resume position, sync on reconnect; no sensitive caching | ⏳ Pending |
| 14 | i18n/theme: Persian default, English-ready, `/fa` + `/en` routes, RTL/LTR, localized dates/numerals, light/dark | Partially done — Persian RTL-first + light/dark done; locale routing pending |
| 15 | Assessment & moderation: deterministic objective scoring (done, 60% threshold), AI-assisted review for subjective/code + human review, appeal flow, **no AI-only permanent bans** | Partially done — deterministic quiz scoring ✅; subjective/code review + moderation/appeal pending |

Constraints for every remaining stage: no production migrations/seeds/SQL/data; no merge of PR #13 (owner merges); single primary PostgreSQL; deny-by-default server RBAC; audited sensitive writes; no fake data; RTL premium design system; full module = model + migration + repository + service + permissions + API/action + UI + states + tests + docs.
