# DEVELOPMENT ROADMAP — CodeNova

> **Audited baseline:** Stage 0 (2026-12-28). Branch `arena/96b70f60-code-nova`
> (PR #12) — Stage 0 docs + Stage 1.1 account lifecycle + Courses module
> (`020f642`) + Content Studio. All green checks: typecheck, lint, **292**
> Vitest tests, `qa:content`, `qa:quizzes`, `qa:db`, `qa:db:pg`,
> `drizzle-kit check`, production build. Playwright E2E is covered by CI
> (browsers blocked in the local sandbox). See `docs/PROJECT_CONTEXT.md` for
> the verified architecture.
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
   - `/admin/reports` — read-only analytics from existing `COUNT`s; **no fabricated numbers**.
   - `/admin/security` — recent `audit_logs` viewer (non-sensitive meta only).
   - `/admin/settings` — read-only config/health summary (`probePgDb`).
2. ~~**Account lifecycle**~~ ✅ **Done (Stage 1.1):** reviewed migration `drizzle-pg/0002_account_disabled_at.sql` adds nullable `users.disabled_at` (NULL = enabled); login and every server-side account check reject disabled accounts; admin **disable/enable** UI with confirmation, race-safe writes (advisory lock), `self_action` + `last_active_admin` guards and audit rows. **Still deferred:** permanent account deletion (own review).
3. **RBAC hardening** (decision needed from owner — see `PROJECT_CONTEXT §8` & §9):
   - Optional fine-grained roles (separate `admin:users` vs `admin:content`) — requires a data-model + migration decision. (Content mutations already check a dedicated `admin:content:manage` permission; only `admin` maps to it today.)
   - Dedicated `user_roles(role)` index as a separate, reviewed migration.
4. **First-admin bootstrap**: choose seed-script vs reviewed SQL; keep it non-destructive and idempotent.
5. **E2E coverage**: ✅ `e2e/admin-courses.spec.ts` and `e2e/admin-content.spec.ts` added this branch (CI). Remaining: extend for reports/security flows; de-flake the intermittent `flows.spec.ts` Monaco test or isolate it.
6. **Hardening**: nonce-based CSP (remove `unsafe-inline`), and verify audit-log retention/rotation.

**Exit criteria:** every admin nav item is real or an explicit, accurate placeholder; account lifecycle works (✅ done); full RBAC audit trail; E2E green on CI (chromium/firefox/webkit).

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

## Phase 3 — Nova Blog & social features
**Goal:** a real Nova Blog plus lightweight social layers on top of the existing user base.

1. **Blog data model** (migration): `posts`, `post_tags`, `comments`, (optional) `reactions`. Author = existing `users` + `user_roles`.
2. **Admin blog management** under `/admin/blog` (currently a placeholder) using the established permission + audit pattern.
3. **Public blog** routes (`/blog`, `/blog/[slug]`) honoring RTL design + SEO (per-article unique titles/descriptions like lessons).
4. **Social**: comments/reactions with server validation, rate limiting (reuse `src/lib/rate-limit.ts`), and moderation hooks; author role checks.
5. **QA**: blog content validation script (frontmatter, slugs, published flags).

**Exit criteria:** blog is CRUD-complete via admin, public-readable, RTL/premium styled, and social actions are rate-limited and moderated.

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
