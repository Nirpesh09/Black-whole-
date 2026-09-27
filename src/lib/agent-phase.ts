export type AgentPhase =
  | "understand"
  | "plan"
  | "research"
  | "build"
  | "verify"
  | "debug"
  | "command"
  | "deploy";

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
