import { createFileRoute } from "@tanstack/react-router";
import { AgentChat } from "@/components/agent/AgentChat";
import { useAgentContext } from "@/components/agent/agent-context";

export const Route = createFileRoute("/_authenticated/agent/$threadId")({
  component: AgentThreadRoute,
});

function AgentThreadRoute() {
  const { agentId } = useAgentContext();
  const { threadId } = Route.useParams();

  // Chat-first: /agent opens straight into the live conversation — no card grid,
  // no stat tiles, no intermediate landing screen.
  return <AgentChat key={threadId} agentId={agentId} threadId={threadId} />;
}
