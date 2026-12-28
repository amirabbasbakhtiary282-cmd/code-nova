import { listPublicExercises } from "@/server/services/content-catalog";
import { LabClient } from "./lab-client";

// Exercise visibility follows the published catalog (DB projection).
export const dynamic = "force-dynamic";

export default async function LabPage() {
  const exercises = await listPublicExercises();
  return <LabClient exercises={exercises} />;
}
