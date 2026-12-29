import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

// Next 16 request proxy (successor of middleware.ts). Uses the edge-safe
// auth config: JWT session verification only — no DB access here.
// Protection rules live in authConfig.callbacks.authorized
// (/dashboard, /profile, /admin, /path, /onboarding, /notifications and /novaverse require a session; guests get redirected
// to /login). Admin authorization (the `admin` role) is enforced server-side
// in the /admin layout, pages and /api/admin routes — the edge proxy cannot
// read roles and must never try to.
export const { auth: proxy } = NextAuth(authConfig);

export default proxy;
