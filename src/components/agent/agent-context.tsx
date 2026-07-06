import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import type { OrbState } from "./AgentOrb";

type AgentContextValue = {
  agentId: string;
  threadsVersion: number;
  refreshThreads: () => void;
  /** Live agent presence — derived from the real chat SSE stream in AgentChat. */
  orbState: OrbState;
  activeSteps: number;
  setPresence: (s: OrbState, activeSteps?: number) => void;
};

const AgentContext = createContext<AgentContextValue | null>(null);

export function AgentProvider({
  agentId,
  children,
}: {
  agentId: string;
  children: ReactNode;
}) {
  const [threadsVersion, setThreadsVersion] = useState(0);
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const [activeSteps, setActiveSteps] = useState(0);

  const refreshThreads = useCallback(() => setThreadsVersion((v) => v + 1), []);
  const setPresence = useCallback((s: OrbState, steps = 0) => {
    setOrbState(s);
    setActiveSteps(steps);
  }, []);

  const value = useMemo(
    () => ({ agentId, threadsVersion, refreshThreads, orbState, activeSteps, setPresence }),
    [agentId, threadsVersion, refreshThreads, orbState, activeSteps, setPresence],
  );
  return <AgentContext.Provider value={value}>{children}</AgentContext.Provider>;
}

export function useAgentContext() {
  const ctx = useContext(AgentContext);
  if (!ctx) throw new Error("useAgentContext must be used within AgentProvider");
  return ctx;
}
