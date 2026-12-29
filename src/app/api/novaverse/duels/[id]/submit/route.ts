import { NextResponse } from "next/server";
import { getRepositories } from "@/server/repositories";
import { submitDuelCode } from "@/server/services/novaverse/social";
import { codeSnapshot, jsonError, novaverseRoute } from "@/server/services/novaverse/http";

export const dynamic = "force-dynamic";

export const POST = novaverseRoute("duelSubmit", async ({ userId, body, now, timeZone }, context) => {
  const rawId = (context as { params?: Promise<{ id?: string }> }).params;
  const params = rawId ? await rawId : undefined;
  const id = Number(params?.id);
  if (!Number.isInteger(id) || id <= 0) return jsonError(400, "invalid_duel");
  const code = codeSnapshot(body.code);
  if (!code) return jsonError(400, "invalid_code");

  const result = await submitDuelCode(getRepositories(), userId, id, code, { now, timeZone });
  if (!result.ok) {
    const status =
      result.reason === "not_found"
        ? 404
        : result.reason === "forbidden"
          ? 403
          : result.reason === "expired"
            ? 410
            : result.reason === "already" || result.reason === "finished"
              ? 409
              : 422;
    return jsonError(status, result.reason);
  }
  return NextResponse.json(result);
});
