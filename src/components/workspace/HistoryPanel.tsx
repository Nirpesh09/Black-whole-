import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, RotateCcw, FileText, X } from "lucide-react";
import { toast } from "sonner";
import {
  listCheckpoints,
  rollbackToCheckpoint,
  type CheckpointRow,
} from "@/lib/checkpoints.functions";
import { Button } from "@/components/ui/button";

/**
 * A12 — real checkpoint history. Each row is a real saved snapshot of the site;
 * "Restore" genuinely writes that snapshot back to the project.
 *
 * Checkpoints v2 — one timeline: each checkpoint is paired with the prompt
 * that created it, and restoring rolls back files + conversation + agent
 * memory for checkpoints that captured them. Older checkpoints restore the
 * site only, and the confirm step says so plainly before anything is applied.
 */
export function HistoryPanel({
  projectId,
  onRestored,
}: {
  projectId: string;
  onRestored?: (html: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<CheckpointRow | null>(null);
  const listFn = useServerFn(listCheckpoints);
  const rollbackFn = useServerFn(rollbackToCheckpoint);
  const qc = useQueryClient();

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open ]);

  const { data: rows } = useQuery({
    queryKey: ["checkpoints", projectId],
    queryFn: () => listFn({ data: { projectId } }),
    enabled: open,
  });

  const restore = useMutation({
    mutationFn: (checkpointId: string) => rollbackFn({ data: { projectId, checkpointId } }),
    onSuccess: (r) => {
      if (!r.ok) return toast.error(r.error);
      setPendingRestore(null);
      toast.success(
        r.has_context
          ? "Restored this version — site, conversation and memory rolled back."
          : "Restored this version.",
      );
      onRestored?.(r.html);
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["checkpoints", projectId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        title="Version history"
      >
        <History className="h-4 w-4" />
        <span className="hidden sm:inline">History</span>
      </Button>

      {open && (
        <div className="fixed inset-0 z-[80] flex justify-end bg-black/60" onClick={() => setOpen(false)}>
          <aside
            className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-black"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <p className="text-sm font-semibold text-white">Version history</p>
               <Button type="button" variant="ghost" size="icon-sm" onClick={() => setOpen(false)} aria-label="Close">
                <X className="h-4 w-4 text-white/50" />
               </Button>
            </header>

            <div className="min-h-0 flex-1 overflow-auto p-3">
              {!rows?.length && (
                <p className="px-1 py-6 text-center text-sm text-white/40">
                  No saved versions yet. One is saved automatically each time the agent finishes a build.
                </p>
              )}
              {(rows ?? []).map((cp) => (
                <div key={cp.id} className="mb-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <p className="text-xs text-white/40">
                    {new Date(cp.created_at).toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-sm text-white">{cp.summary}</p>
                  {cp.prompt_excerpt && (
                    <p className="mt-1 line-clamp-2 text-xs text-white/50">
                      Prompt: &ldquo;{cp.prompt_excerpt}&rdquo;
                    </p>
                  )}
                  <p className="mt-1 text-xs text-white/40">
                    {cp.files_changed.length} file{cp.files_changed.length === 1 ? "" : "s"}
                    {cp.has_context &&
                      ` · ${cp.message_count} message${cp.message_count === 1 ? "" : "s"} · ${cp.memory_count} memor${cp.memory_count === 1 ? "y" : "ies"}`}
                  </p>

                  {pendingRestore?.id === cp.id ? (
                    <div className="mt-3 rounded-lg border border-white/15 bg-black p-3">
                      <p className="text-xs font-medium text-white">Restore this version?</p>
                      <p className="mt-1 text-xs leading-relaxed text-white/60">
                        {cp.has_context
                          ? `This will restore ${cp.files_changed.length} file${cp.files_changed.length === 1 ? "" : "s"} · ${cp.message_count} message${cp.message_count === 1 ? "" : "s"} · ${cp.memory_count} memor${cp.memory_count === 1 ? "y" : "ies"}. Anything created after this checkpoint will be rolled back.`
                          : `This will restore ${cp.files_changed.length} file${cp.files_changed.length === 1 ? "" : "s"} only. This checkpoint was saved before conversation and memory snapshots existed, so the chat and memory stay as they are.`}
                      </p>
                      <div className="mt-2.5 flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => restore.mutate(cp.id)}
                          disabled={restore.isPending}
                        >
                          <RotateCcw className="h-3 w-3" />{" "}
                          {restore.isPending ? "Restoring…" : "Restore"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setPendingRestore(null)}
                          disabled={restore.isPending}
                          className="text-white/60"
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setPendingRestore(cp)}
                        disabled={restore.isPending}
                      >
                        <RotateCcw className="h-3 w-3" /> Restore
                      </Button>
                      {cp.files_changed.length > 0 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setExpanded(expanded === cp.id ? null : cp.id)}
                          className="text-white/50"
                        >
                          <FileText className="h-3 w-3" />
                          {cp.files_changed.length} file{cp.files_changed.length === 1 ? "" : "s"}
                        </Button>
                      )}
                    </div>
                  )}
                  {expanded === cp.id && (
                    <ul className="mt-2 space-y-0.5">
                      {cp.files_changed.map((f) => (
                        <li key={f.path} className="truncate text-xs text-white/40">
                          {f.path} · {(f.bytes / 1024).toFixed(1)} KB
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
