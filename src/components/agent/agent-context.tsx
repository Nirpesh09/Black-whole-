import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";

type AgentContextValue = {
  agentId: string;
  threadsVersion: number;
  refreshThreads: () => void;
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
  const refreshThreads = useCallback(() => setThreadsVersion((v) => v + 1), []);
  const value = useMemo(
    () => ({ agentId, threadsVersion, refreshThreads }),
    [agentId, threadsVersion, refreshThreads],
  );
  return <AgentContext.Provider value={value}>{children}</AgentContext.Provider>;
}

export function useAgentContext() {
  const ctx = useContext(AgentContext);
  if (!ctx) throw new Error("useAgentContext must be used within AgentProvider");
  return ctx;
}
