import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SuperagentLogo } from "@/components/agent/SuperagentLogo";
import { listProjects, createProject } from "@/lib/projects.functions";

export const Route = createFileRoute("/_authenticated/agent/")({
  component: AgentIndex,
});

/**
 * The old parallel chat path has been retired: there is now ONE builder, the
 * project workspace. /agent forwards to the user's most recent project and
 * creates one when they have none.
 */
function AgentIndex() {
  const navigate = useNavigate();
  const listFn = useServerFn(listProjects);
  const createFn = useServerFn(createProject);
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    (async () => {
      try {
        const rows = (await listFn()) as { id: string }[];
        const target = rows.length
          ? rows[0]
          : ((await createFn({ data: { prompt: "New project" } })) as { id: string });
        navigate({
          to: "/workspace/$projectId",
          params: { projectId: target.id },
          replace: true,
        });
      } catch {
        navigate({ to: "/dashboard", replace: true });
      }
    })();
  }, [listFn, createFn, navigate]);

  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
      <SuperagentLogo size={56} />
      <p className="text-sm" style={{ color: "#6B6B6B" }}>
        Opening your workspace…
      </p>
    </div>
  );
}
