import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { OrbState } from "./AgentOrb";
import type { StepKind } from "./ExecutionLog";

type AgentContextValue = {
  agentId: string;
  threadsVersion: number;
  refreshThreads: () => void;
  /** Live agent presence — derived from the real chat SSE stream in AgentChat. */
  orbState: OrbState;
  activeSteps: number;
  /** The currently most-active real step kind → tints the orb while working. */
  activeKind: StepKind | null;
  setPresence: (s: OrbState, activeSteps?: number, activeKind?: StepKind | null) => void;
};

const AgentContext = createContext<AgentContextValue | null>(null);

export function AgentProvider({ agentId, children }: { agentId: string; children: ReactNode }) {
  const [threadsVersion, setThreadsVersion] = useState(0);
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const [activeSteps, setActiveSteps] = useState(0);
  const [activeKind, setActiveKind] = useState<StepKind | null>(null);

  const refreshThreads = useCallback(() => setThreadsVersion((v) => v + 1), []);
  const setPresence = useCallback((s: OrbState, steps = 0, kind: StepKind | null = null) => {
    setOrbState(s);
    setActiveSteps(steps);
    setActiveKind(kind);
  }, []);

  const value = useMemo(
    () => ({
      agentId,
      threadsVersion,
      refreshThreads,
      orbState,
      activeSteps,
      activeKind,
      setPresence,
    }),
    [agentId, threadsVersion, refreshThreads, orbState, activeSteps, activeKind, setPresence],
  );
  return <AgentContext.Provider value={value}>{children}</AgentContext.Provider>;
}

export function useAgentContext() {
  const ctx = useContext(AgentContext);
  if (!ctx) throw new Error("useAgentContext must be used within AgentProvider");
  return ctx;
}
