import { NextResponse } from "next/server";
import { getActiveAccount } from "@/server/authz/account";
import { isRepositoryNotFoundError } from "@/server/repositories";
import { addMilestoneForUser, ProjectValidationError } from "@/server/services/projects";

export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  if (access.status === "disabled") return NextResponse.json({ ok: false, error: "account_disabled" }, { status: 403 });
  const projectId = Number((await ctx.params).id);
  if (!Number.isInteger(projectId) || projectId <= 0) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON body" }, { status: 400 });
  }
  try {
    const milestone = await addMilestoneForUser(access.account.id, projectId, body);
    return NextResponse.json({ ok: true, milestone }, { status: 201 });
  } catch (err) {
    if (err instanceof ProjectValidationError) {
      return NextResponse.json({ ok: false, error: "validation", field: err.field, message: err.message }, { status: 400 });
    }
    if (isRepositoryNotFoundError(err)) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    console.error("[projects] milestone create failed");
    return NextResponse.json({ ok: false, error: "internal" }, { status: 500 });
  }
}
