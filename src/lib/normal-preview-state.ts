import type { MissionRunOutcome } from "./mission-run-state";

export function canRevealNormalPreview(outcome: MissionRunOutcome | null, checksOk: unknown) {
  return outcome === "completed" && checksOk === true;
}
