import { NextResponse } from "next/server";
import { getActiveAccount } from "@/server/authz/account";
import { getRepositories, isRepositoryNotFoundError } from "@/server/repositories";

export const dynamic = "force-dynamic";

async function ownedIds(ctx: { params: Promise<{ id: string; milestoneId: string }> }) {
  const params = await ctx.params;
  const milestoneId = Number(params.milestoneId);
  return Number.isInteger(milestoneId) && milestoneId > 0 ? milestoneId : null;
}

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string; milestoneId: string }> }) {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  if (access.status === "disabled") return NextResponse.json({ ok: false, error: "account_disabled" }, { status: 403 });
  const milestoneId = await ownedIds(ctx);
  if (!milestoneId) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  let body: { done?: unknown } = {};
  try {
    body = (await request.json()) as { done?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON body" }, { status: 400 });
  }
  if (typeof body.done !== "boolean") {
    return NextResponse.json({ ok: false, error: "validation", field: "done", message: "مقدار done باید true یا false باشد." }, { status: 400 });
  }
  try {
    const milestone = await getRepositories().projects.setMilestoneDone(access.account.id, milestoneId, body.done);
    return NextResponse.json({ ok: true, milestone });
  } catch (err) {
    if (isRepositoryNotFoundError(err)) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    console.error("[projects] milestone update failed");
    return NextResponse.json({ ok: false, error: "internal" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string; milestoneId: string }> }) {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  if (access.status === "disabled") return NextResponse.json({ ok: false, error: "account_disabled" }, { status: 403 });
  const milestoneId = await ownedIds(ctx);
  if (!milestoneId) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  const deleted = await getRepositories().projects.deleteMilestone(access.account.id, milestoneId);
  if (!deleted) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
