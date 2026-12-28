import { NextResponse } from "next/server";
import { getActiveAccount } from "@/server/authz/account";
import { checkRateLimit } from "@/lib/rate-limit";
import { issueCertificateIfEligible, listMyCertificates } from "@/server/services/projects";

export const dynamic = "force-dynamic";

async function guard() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") return { error: NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 }) };
  if (access.status === "disabled") return { error: NextResponse.json({ ok: false, error: "account_disabled" }, { status: 403 }) };
  return { userId: access.account.id };
}

export async function GET() {
  const g = await guard();
  if (g.error) return g.error;
  const certificates = await listMyCertificates(g.userId!);
  return NextResponse.json({ ok: true, certificates });
}

export async function POST(request: Request) {
  const g = await guard();
  if (g.error) return g.error;
  const userId = g.userId!;
  const rl = checkRateLimit(`certificates:issue:${userId}`, 10, 60_000);
  if (!rl.ok) return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });

  let body: { courseSlug?: unknown } = {};
  try {
    body = (await request.json()) as { courseSlug?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON body" }, { status: 400 });
  }
  if (typeof body.courseSlug !== "string" || !body.courseSlug) {
    return NextResponse.json({ ok: false, error: "validation", field: "courseSlug", message: "courseSlug لازم است." }, { status: 400 });
  }
  const result = await issueCertificateIfEligible(userId, body.courseSlug);
  if (!result.ok) {
    const status = result.reason === "course_not_found" ? 404 : 422;
    return NextResponse.json({ ok: false, error: result.reason }, { status });
  }
  return NextResponse.json(
    { ok: true, certificate: result.certificate, alreadyExisted: result.alreadyExisted },
    { status: result.alreadyExisted ? 200 : 201 },
  );
}
