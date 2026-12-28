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
   ✅ and Phase 2 (user management: list, role grant/revoke, audit, race-safe)
   ✅ (PR #10 + #11) and Stage 1.1 (account lifecycle: enable/disable with
   login/session enforcement, race-safe + audited) ✅
   (`docs/ADMIN.md` + `docs/PROJECT_CONTEXT.md`).
   Remaining modules (courses/content/blog/reports/security/settings CRUD,
   permanent account deletion) are still placeholders ⏳.
8. Advanced motion & UX pass (parallax, sticky sections, reduced-motion,
   skeletons, page transitions) ⏳
9. Additional public pages: pricing, about, blog, roadmap, faq, contact,
   changelog ⏳ (profile exists; blog is future work in Phase 3)
10. Secure code runner architecture (isolated execution) ⏳
11. Nova AI internal intelligence engine ⏳ (Phase 2 of the development roadmap)
12. Project ecosystem, portfolio & certificates ⏳
13. Learning paths (incl. WordPress import) ⏳
14. Notifications, i18n, PWA & offline ⏳
15. Performance/security hardening + release pipeline ⏳

> The full, ordered implementation plan (7 stages) lives in
> `docs/DEVELOPMENT_ROADMAP.md`. This file is the historical product checklist.
