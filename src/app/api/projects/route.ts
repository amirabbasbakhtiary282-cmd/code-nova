import { NextResponse } from "next/server";
import { getActiveAccount } from "@/server/authz/account";
import { getRepositories } from "@/server/repositories";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  createProjectForUser,
  ProjectValidationError,
} from "@/server/services/projects";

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
  const projects = await getRepositories().projects.listOwnProjects(g.userId!);
  return NextResponse.json({ ok: true, projects });
}

export async function POST(request: Request) {
  const g = await guard();
  if (g.error) return g.error;
  const userId = g.userId!;
  const rl = checkRateLimit(`projects:create:${userId}`, 30, 60_000);
  if (!rl.ok) return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON body" }, { status: 400 });
  }
  try {
    const project = await createProjectForUser(userId, body);
    return NextResponse.json({ ok: true, project }, { status: 201 });
  } catch (err) {
    if (err instanceof ProjectValidationError) {
      return NextResponse.json({ ok: false, error: "validation", field: err.field, message: err.message }, { status: 400 });
    }
    console.error("[projects] create failed");
    return NextResponse.json({ ok: false, error: "internal" }, { status: 500 });
  }
}
