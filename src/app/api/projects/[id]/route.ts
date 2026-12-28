import { NextResponse } from "next/server";
import { getActiveAccount } from "@/server/authz/account";
import { getRepositories, isRepositoryNotFoundError } from "@/server/repositories";
import {
  deleteProjectForUser,
  ProjectValidationError,
  updateProjectForUser,
} from "@/server/services/projects";

export const dynamic = "force-dynamic";

async function guard() {
  const access = await getActiveAccount();
  if (access.status === "unauthenticated") return { error: NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 }) };
  if (access.status === "disabled") return { error: NextResponse.json({ ok: false, error: "account_disabled" }, { status: 403 }) };
  return { userId: access.account.id };
}

function parseId(params: { id: string }): number | null {
  const n = Number(params.id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard();
  if (g.error) return g.error;
  const projectId = parseId(await ctx.params);
  if (!projectId) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  const project = await getRepositories().projects.getOwnProject(g.userId!, projectId);
  if (!project) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true, project });
}

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard();
  if (g.error) return g.error;
  const projectId = parseId(await ctx.params);
  if (!projectId) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid JSON body" }, { status: 400 });
  }
  try {
    const project = await updateProjectForUser(g.userId!, projectId, body);
    return NextResponse.json({ ok: true, project });
  } catch (err) {
    if (err instanceof ProjectValidationError) {
      return NextResponse.json({ ok: false, error: "validation", field: err.field, message: err.message }, { status: 400 });
    }
    if (isRepositoryNotFoundError(err)) {
      return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    }
    console.error("[projects] update failed");
    return NextResponse.json({ ok: false, error: "internal" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard();
  if (g.error) return g.error;
  const projectId = parseId(await ctx.params);
  if (!projectId) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  const deleted = await deleteProjectForUser(g.userId!, projectId);
  if (!deleted) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
