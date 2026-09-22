import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, RotateCcw, FileText, X } from "lucide-react";
import { toast } from "sonner";
import { listCheckpoints, rollbackToCheckpoint } from "@/lib/checkpoints.functions";
import { Button } from "@/components/ui/button";

/**
 * A12 — real checkpoint history. Each row is a real saved snapshot of the site;
 * "Restore" genuinely writes that snapshot back to the project.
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
  }, [open]);

  const { data: rows } = useQuery({
    queryKey: ["checkpoints", projectId],
    queryFn: () => listFn({ data: { projectId } }),
    enabled: open,
  });

  const restore = useMutation({
    mutationFn: (checkpointId: string) => rollbackFn({ data: { projectId, checkpointId } }),
    onSuccess: (r) => {
      if (!r.ok) return toast.error(r.error);
      toast.success("Restored this version.");
      onRestored?.(r.html);
      qc.invalidateQueries({ queryKey: ["project", projectId] });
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
        <div className="fixed inset-0 z-[80] flex justify-end bg-foreground/20" onClick={() => setOpen(false)}>
          <aside
            className="flex h-full w-full max-w-md flex-col border-l border-border/60 bg-background"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between border-b border-border/60 px-4 py-3">
              <p className="text-sm font-semibold">Version history</p>
               <Button type="button" variant="ghost" size="icon-sm" onClick={() => setOpen(false)} aria-label="Close">
                <X className="h-4 w-4 text-muted-foreground" />
               </Button>
            </header>

            <div className="min-h-0 flex-1 overflow-auto p-3">
              {!rows?.length && (
                <p className="px-1 py-6 text-center text-sm text-muted-foreground">
                  No saved versions yet. One is saved automatically each time the agent finishes a build.
                </p>
              )}
              {(rows ?? []).map((cp) => (
                <div key={cp.id} className="mb-2 rounded-xl border border-border/60 p-3">
                  <p className="text-xs text-muted-foreground">
                    {new Date(cp.created_at).toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-sm">{cp.summary}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => restore.mutate(cp.id)}
                      disabled={restore.isPending}
                    >
                      <RotateCcw className="h-3 w-3" /> Restore
                    </Button>
                    {cp.files_changed.length > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => setExpanded(expanded === cp.id ? null : cp.id)}
                        className="text-muted-foreground"
                      >
                        <FileText className="h-3 w-3" />
                        {cp.files_changed.length} file{cp.files_changed.length === 1 ? "" : "s"}
                      </Button>
                    )}
                  </div>
                  {expanded === cp.id && (
                    <ul className="mt-2 space-y-0.5">
                      {cp.files_changed.map((f) => (
                        <li key={f.path} className="truncate text-xs text-muted-foreground">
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
