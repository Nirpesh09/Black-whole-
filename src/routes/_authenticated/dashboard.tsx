import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Studio } from "@/components/observatory/Studio";
import { supabase } from "@/integrations/supabase/client";
import {
  createProject,
  listProjects,
  deleteProject,
  renameProject,
} from "@/lib/projects.functions";
import { diagCarryValue, diagValidatedValue } from "@/lib/diag-flag";
import { takePendingPrompt } from "@/lib/pending-prompt";
import { osBrief } from "@/lib/os-mode";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [{ title: "Dashboard — Black Whole" }, { name: "robots", content: "noindex" }],
  }),
  validateSearch: (s: Record<string, unknown>): { diag?: boolean; checkout?: string } => ({
    diag: diagValidatedValue(s.diag),
    checkout: typeof s.checkout === "string" ? s.checkout : undefined,
  }),
  component: Dashboard,
});

function Dashboard() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const client = useQueryClient();
  const list = useServerFn(listProjects),
    make = useServerFn(createProject);
  const rename = useServerFn(renameProject),
    remove = useServerFn(deleteProject);
  const {
    data = [],
    isPending,
    isError,
    refetch,
  } = useQuery({ queryKey: ["projects", user.id], queryFn: () => list() });
  const invalidate = () =>
    Promise.all(
      ["projects", "projects-page"].map((key) => client.invalidateQueries({ queryKey: [key] })),
    );
  const open = (projectId: string, fresh = false) =>
    navigate({
      to: "/workspace/$projectId",
      params: { projectId },
      search: { fresh: fresh || undefined, diag: diagCarryValue(window.location.search) },
    });
  const session = user.id + "|" + (user.last_sign_in_at ?? user.created_at);
  const name = String(
    user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.email?.split("@")[0] ||
      "My profile",
  );
  return (
    <Studio
      key={session}
      session={session}
      name={name}
      pending={takePendingPrompt}
      projects={data}
      loading={isPending}
      error={isError}
      retry={() => void refetch()}
      open={(id) => void open(id)}
      create={async (text, format) => {
        const prompt =
          format === "Android OS" || format === "Windows OS"
            ? osBrief(format === "Android OS" ? "android" : "windows", text)
            : format === "Website"
              ? text
              : `Build type: ${format}.\n\nRequest: ${text}`;
        if (prompt.length > 4000)
          throw new Error(
            `Shorten your description by ${prompt.length - 4000} characters for this format.`,
          );
        const project = await make({ data: { prompt } });
        void invalidate();
        await open(project.id, true);
      }}
      edit={async (id, next) => {
        if (next === null) await remove({ data: { id } });
        else await rename({ data: { projectId: id, name: next } });
        await invalidate();
      }}
      signOut={async () => {
        const { error } = await supabase.auth.signOut({ scope: "local" });
        if (error) throw error;
        client.clear();
        window.location.replace("/auth");
      }}
    />
  );
}
