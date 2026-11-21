import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listConfigs, upsertConfig } from "@/lib/project-secrets.functions";
import { Button } from "@/components/ui/button";

export function ProjectInstructions({ projectId }: { projectId: string }) {
  const list = useServerFn(listConfigs);
  const save = useServerFn(upsertConfig);
  const client = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const queryKey = ["project-configs", projectId];
  const query = useQuery({ queryKey, queryFn: () => list({ data: { projectId } }) });
  const saved =
    query.data?.configs.find((item) => item.key === "AGENT_PROJECT_INSTRUCTIONS")?.value ?? "";
  const mutation = useMutation({
    mutationFn: (value: string) =>
      save({ data: { projectId, key: "AGENT_PROJECT_INSTRUCTIONS", value } }),
    onSuccess: async (_, value) => {
      await client.invalidateQueries({ queryKey });
      setDraft((current) => (current === value ? null : current));
      toast.success("Project instructions saved");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Could not save instructions"),
  });
  return (
    <section className="max-w-2xl space-y-5">
      <div>
        <h2 className="text-2xl font-semibold">Project instructions</h2>
        <p className="mt-2 text-sm leading-6 text-zinc-400">
          Give your agent lasting context about your audience, design, coding conventions, and
          acceptance criteria. Saved instructions apply to future build requests in this project.
        </p>
      </div>
      {query.isPending ? (
        <p role="status">Loading instructions…</p>
      ) : query.isError ? (
        <div role="alert">
          <p>Could not load project instructions.</p>
          <Button onClick={() => void query.refetch()}>Retry</Button>
        </div>
      ) : (
        <>
          <label htmlFor="project-instructions" className="block text-sm font-medium">
            Instructions for this project
          </label>
          <textarea
            id="project-instructions"
            value={draft ?? saved}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={8192}
            rows={14}
            className="w-full resize-y rounded-xl border border-white/10 bg-white/5 p-4 text-sm leading-6"
            placeholder="Audience and goals…\nDesign and accessibility requirements…\nCoding conventions…\nHow to verify success…"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-zinc-400">
              {(draft ?? saved).length} / 8192 characters
            </span>
            <Button
              disabled={mutation.isPending || draft === null || draft === saved}
              onClick={() => mutation.mutate(draft ?? saved)}
            >
              {mutation.isPending ? "Saving…" : "Save instructions"}
            </Button>
          </div>
          <p className="text-xs text-zinc-500">
            Store credentials in Secrets. These instructions are visible project configuration.
          </p>
        </>
      )}
    </section>
  );
}
