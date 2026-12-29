# ROADMAP (Updated)

1. Foundation UI + RTL + core pages ✅
2. Frontend rebuild v2 (motion, hero, progress layer, real lab) ✅
3. Core bug-fix pass (progress store infinite loop, offline fonts/build,
   lesson preview staleness, lab rewrite, streak timezone, lint) ✅
4. Auth + DB integration ✅ (live: PostgreSQL + Drizzle + NextAuth v5
   Credentials, repository interface; legacy SQLite driver + Prisma/MySQL
   reference kept for rollback —
   activation requires an unrestricted machine, see prisma/README.md)
5. Content expansion: 10 courses / 82 lessons / 164 exercises ✅ (QA-verified
   via `npm run qa:content` — see `docs/CONTENT_PROGRESS.md`)
6. Quiz engine + exercise judging ✅ (server-side answer keys, 60% pass
   threshold; heuristic lab checker only — isolated runner still ⏳)
7. Admin panel — Phase 1 (stats, modular nav, server-side RBAC, placeholders)
   ✅, Phase 2 (user management: list, role grant/revoke, audit, race-safe)
   ✅ (PR #10 + #11), Stage 1.1 (account lifecycle: enable/disable with
   login/session enforcement, race-safe + audited) ✅, Stage 4 (courses CRUD)
   ✅, Stage 5 (Content Studio: lessons/exercises as DB entities, revisions +
   rollback, published-only projections) ✅, Stage 6 / Phase 2 completion
   (full RBAC matrix + permission-aware nav, real `/admin/reports` aggregate
   trends, real `/admin/security` audit viewer, real `/admin/settings` with
   enforced registration gate + public banner, super_admin-only settings/
   admin-role grants, data-driven user role management) ✅
   (`docs/ADMIN.md` + `docs/PROJECT_CONTEXT.md`).
   Done: `/admin/blog` is real ✅ (review queue, audited publish/reject/hide,
   report resolution). Content Studio now enforces the full lifecycle
   **Draft → Review → Approved → Published** with author/reviewer permission
   separation ✅ (PR #15, `admin:content:review`). Remaining: permanent account
   deletion remains deferred. E2E: the sandbox cannot download Playwright
   browsers (CDN blocked), but the **GitHub Actions E2E job runs real
   Chromium/Firefox/WebKit suites and is green** (117/117, no flaky — PR #15
   CI, SHA `af9a97b`). Two CI-only failures were fixed at the root, not
   papered over: lifecycle confirmations are published to a page-level banner
   because a status transition revalidates the page and unmounts the button
   that reported it, and the Lab spec inserts its line with a single input
   event instead of per-character typing that Monaco dropped under load.
8. Advanced motion & UX pass ◐ (reveal/stagger, shared skeletons + route
   `loading.tsx`, sticky sections, reduced-motion ✅; parallax deferred)
9. Additional public pages: pricing, about, roadmap, faq, contact,
   changelog ⏳ (profile exists; **Nova Blog is live** in Phase 3: /blog, /blog/[slug],
   /blog/author/[username], /blog/me, /notifications)
10. Secure code runner architecture (isolated execution) ⏳
11. Nova AI internal intelligence engine ✅ (provider chain + TF-IDF retrieval
   with sources/confidence, three-level tutor, code complexity, mastery
   estimates, `/nova` hub; external providers optional server-side — PR #16)
12. Project ecosystem, portfolio & certificates ✅ (projects + milestones,
   public portfolio, certificates with public verification + QR)
13. Learning paths (incl. WordPress import) ✅ (curated Persian paths + deterministic engine + «این را بلدم»;
    WordPress import still ⏳)
14. Notifications ✅ (per-category in-app + Web Push wiring; VAPID keys required to actually deliver),
    i18n ⏳, PWA/installability ✅ (manifest + push-only service worker), offline ⏳
15. Performance/security hardening + release pipeline ⏳

> The full, ordered implementation plan (7 stages) lives in
> `docs/DEVELOPMENT_ROADMAP.md`. This file is the historical product checklist.
