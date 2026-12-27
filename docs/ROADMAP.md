# ROADMAP (Updated)

1. Foundation UI + RTL + core pages ✅
2. Frontend rebuild v2 (motion, hero, progress layer, real lab) ✅
3. Core bug-fix pass (progress store infinite loop, offline fonts/build,
   lesson preview staleness, lab rewrite, streak timezone, lint) ✅
4. Auth + DB integration ✅ (live: PostgreSQL + Drizzle + NextAuth v5
   Credentials, repository interface; legacy SQLite driver + Prisma/MySQL
   reference kept for rollback —
   activation requires an unrestricted machine, see prisma/README.md)
5. Content expansion: 10 courses / 80+ lessons ⏳ (next)
6. Advanced motion & UX pass (parallax, sticky sections, reduced-motion,
   skeletons, page transitions) ⏳
7. Additional pages: pricing, about, blog, roadmap, faq, contact, profile,
   changelog ⏳
8. Secure code runner architecture (isolated execution) ⏳
9. Exercise judging and quiz engine ⏳
10. Admin panel and analytics ⏳ (مرحله اول: داشبورد آمار واقعی + ناوبری
    ماژولار + RBAC سمت سرور + placeholderها — `docs/ADMIN.md`؛ ماژول‌های
    مدیریتی و گزارش‌گیری پیشرفته باقی‌مانده)
11. Persian AI tutor ⏳
12. Performance/security hardening + release pipeline ⏳
