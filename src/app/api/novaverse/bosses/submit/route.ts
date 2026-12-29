import { NextResponse } from "next/server";
import { getRepositories } from "@/server/repositories";
import { submitBossStep } from "@/server/services/novaverse/bosses";
import { boundedString, codeSnapshot, jsonError, novaverseRoute } from "@/server/services/novaverse/http";

export const dynamic = "force-dynamic";

/**
 * One verified boss step. The payload is either an editor snapshot (`code`,
 * a JSON string) or quiz selections (`selectedOptionIds`) — both are graded on
 * the server; a client-provided "passed" flag is ignored entirely.
 */
export const POST = novaverseRoute("bossStep", async ({ userId, body, now, timeZone, seasonId }) => {
  const bossKey = boundedString(body.bossKey, 80);
  const stepKey = boundedString(body.stepKey, 160);
  if (!bossKey || !stepKey) return jsonError(400, "invalid_step");

  const code = body.code === undefined ? undefined : codeSnapshot(body.code);
  if (body.code !== undefined && code === null) return jsonError(400, "invalid_code");

  let selectedOptionIds: string[] | undefined;
  if (body.selectedOptionIds !== undefined) {
    if (!Array.isArray(body.selectedOptionIds)) return jsonError(400, "invalid_selection");
    selectedOptionIds = body.selectedOptionIds
      .filter((value): value is string => typeof value === "string" && value.length > 0 && value.length <= 40)
      .slice(0, 12);
    if (selectedOptionIds.length === 0) return jsonError(400, "invalid_selection");
  }

  const result = await submitBossStep(
    getRepositories(),
    userId,
    { bossKey, stepKey, code, selectedOptionIds },
    { now, timeZone, seasonId },
  );
  if (!result.ok) {
    const status =
      result.reason === "unknown-boss" || result.reason === "unknown-step"
        ? 404
        : result.reason === "locked"
          ? 403
          : result.reason === "failed-check"
            ? 422
            : 400;
    return jsonError(status, result.reason);
  }
  return NextResponse.json(result);
});
