export type MissionRunOutcome = "awaiting_approval" | "completed" | "failed" | "cancelled";

export function missionRunOutcome(status: unknown, progress: unknown): MissionRunOutcome | null {
  if (status === "failed") return "failed";
  if (status === "stopped") return "cancelled";
  if (status !== "completed") return null;

  return (progress as { awaitingApproval?: unknown } | null)?.awaitingApproval === true
    ? "awaiting_approval"
    : "completed";
}

export function isApprovalPlanResult(output: unknown): boolean {
  const result = output as {
    awaiting_approval?: unknown;
    plan?: { awaiting_approval?: unknown };
  } | null;
  return result?.awaiting_approval === true && result.plan?.awaiting_approval === true;
}
