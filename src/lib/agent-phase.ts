export type AgentPhase =
  "understand" | "plan" | "research" | "build" | "verify" | "debug" | "command" | "deploy";

export const PHASE_LABEL: Record<AgentPhase, string> = {
  understand: "Understanding the request",
  plan: "Planning",
  research: "Researching",
  build: "Writing code",
  verify: "Verifying",
  debug: "Debugging",
  command: "Running commands",
  deploy: "Publishing",
};

export const PHASE_HUE: Record<AgentPhase, string> = {
  understand: "#8B5CF6",
  plan: "#3B82F6",
  research: "#22D3EE",
  build: "#F0A63A",
  verify: "#10B981",
  debug: "#F43F5E",
  command: "#EAB308",
  deploy: "#EC4899",
};

export type AgentPhaseSnapshot = { phase: AgentPhase; ts: number };

export function readAgentPhase(value: unknown): AgentPhaseSnapshot | undefined {
  if (!value || typeof value !== "object") return;
  const { phase, ts } = value as Record<string, unknown>;
  if (typeof phase !== "string" || !Object.hasOwn(PHASE_LABEL, phase)) return;
  if (typeof ts !== "number" || !Number.isFinite(ts)) return;
  return { phase: phase as AgentPhase, ts };
}

export function latestAgentPhase(previous: unknown, incoming: unknown) {
  const current = readAgentPhase(previous);
  const next = readAgentPhase(incoming);
  return next && (!current || next.ts >= current.ts) ? next : current;
}

export function missionPhaseLabel(phase: AgentPhase) {
  return phase === "deploy" ? "Preparing preview" : PHASE_LABEL[phase];
}
