import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SuperagentLogo } from "@/components/agent/SuperagentLogo";
import { listThreads, createThread } from "@/lib/agent-threads.functions";
import { useAgentContext } from "@/components/agent/agent-context";

export const Route = createFileRoute("/_authenticated/agent/")({
  component: AgentIndex,
});

function AgentIndex() {
  const { agentId, refreshThreads } = useAgentContext();
  const navigate = useNavigate();
  const listFn = useServerFn(listThreads);
  const createFn = useServerFn(createThread);
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    (async () => {
      try {
        const rows = (await listFn({ data: { agentId } })) as { id: string }[];
        if (rows.length) {
          navigate({ to: "/agent/$threadId", params: { threadId: rows[0].id }, replace: true });
          return;
        }
        const t = (await createFn({ data: { agentId } })) as { id: string };
        refreshThreads();
        navigate({ to: "/agent/$threadId", params: { threadId: t.id }, replace: true });
      } catch {
        /* stay on loader */
      }
    })();
  }, [agentId, listFn, createFn, navigate, refreshThreads]);

  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
      <SuperagentLogo size={56} />

      <p className="text-sm" style={{ color: "#6B6B6B" }}>
        Opening your conversation…
      </p>
    </div>
  );
}
