import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  History,
  RotateCcw,
  Trash2,
  X,
  Check,
  FileStack,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import {
  listCheckpoints,
  getCheckpoint,
  deleteCheckpoint,
  applyCheckpointContext,
  type CheckpointFile,
} from "@/lib/checkpoint.functions";

type CheckpointRow = {
  id: string;
  summary: string;
  files_changed?: any;
  created_at: string;
  has_context?: boolean;
  message_count?: number;
  memory_count?: number;
  prompt_excerpt?: string | null;
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function fileCount(row: CheckpointRow): number {
  return Array.isArray(row.files_changed) ? row.files_changed.length : 0;
}

function restoreCountsLabel(row: CheckpointRow): string {
  const files = fileCount(row);
  const parts = [`${files} file${files === 1 ? "" : "s"}`];
  if (row.has_context) {
    const messages = row.message_count ?? 0;
    const memories = row.memory_count ?? 0;
    parts.push(`${messages} message${messages === 1 ? "" : "s"}`);
    parts.push(`${memories} memor${memories === 1 ? "y" : "ies"}`);
  }
  return parts.join(" · ");
}

export function CheckpointHistory({
  projectId,
  onRestore,
}: {
  projectId: string;
  onRestore: (files: CheckpointFile[], name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<CheckpointRow[]>([]);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<CheckpointRow | null>(null);
  const listFn = useServerFn(listCheckpoints);
  const getFn = useServerFn(getCheckpoint);
  const delFn = useServerFn(deleteCheckpoint);
  const applyContextFn = useServerFn(applyCheckpointContext);

  async function refresh() {
    setLoading(true);
    try {
      const data = await listFn({ data: { projectId } });
      setRows(data as CheckpointRow[]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load history");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projectId]);

  async function handleRestore(row: CheckpointRow) {
    setRestoring(row.id);
    try {
      const cp = await getFn({ data: { checkpointId: row.id } });
      onRestore(cp.files, cp.summary);
      // Checkpoints v2: roll the conversation + agent memory back too.
      // Files-only checkpoints (saved before v2) skip this step entirely.
      if (cp.has_context) {
        await applyContextFn({ data: { checkpointId: row.id } });
      }
      toast.success(`Restored "${row.summary}"`);
      setPendingRestore(null);
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Restore failed");
    } finally {
      setRestoring(null);
    }
  }

  async function handleDelete(row: CheckpointRow) {
    // Optimistic: remove the row immediately, restore it if the server fails.
    const prev = rows;
    setRows((p) => p.filter((r) => r.id !== row.id));
    try {
      await delFn({ data: { checkpointId: row.id } });
      toast.success("Checkpoint deleted");
    } catch (e) {
      setRows(prev);
      toast.error(e instanceof Error ? e.message : "Delete failed");
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium text-white/80 transition hover:bg-white/10 hover:text-white"
        title="Project history"
      >
        <History className="h-4 w-4" />
        History
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="grid h-8 w-8 place-items-center rounded-lg bg-white/5">
                  <History className="h-4 w-4 text-white/70" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">Project history</h3>
                  <p className="text-xs text-white/40">
                    {rows.length} checkpoint{rows.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-white/40 transition hover:bg-white/10 hover:text-white"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Timeline */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-white/40">
                  <Spinner className="h-4 w-4 animate-spin" /> Loading checkpoints…
                </div>
              ) : rows.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-12 text-center">
                  <FileStack className="h-8 w-8 text-white/20" />
                  <p className="text-sm text-white/40">No checkpoints yet</p>
                  <p className="max-w-xs text-xs text-white/30">
                    Checkpoints are created automatically before major changes, so you can
                    always roll back.
                  </p>
                </div>
              ) : (
                <div className="relative">
                  {/* vertical line */}
                  <div className="absolute bottom-2 left-[15px] top-2 w-px bg-white/10" />
                  <div className="space-y-3">
                    {rows.map((row, i) => (
                      <div key={row.id} className="relative flex gap-4">
                        {/* dot */}
                        <div
                          className={`relative z-10 mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full border ${
                            i === 0
                              ? "border-white/30 bg-white/10"
                              : "border-white/10 bg-black"
                          }`}
                        >
                          {i === 0 ? (
                            <Check className="h-3.5 w-3.5 text-white" />
                          ) : (
                            <div className="h-1.5 w-1.5 rounded-full bg-white/30" />
                          )}
                        </div>
                        {/* card */}
                        <div className="flex-1 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 transition hover:border-white/20">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-white">
                                {row.summary}
                              </p>
                              {row.prompt_excerpt && (
                                <p className="mt-0.5 line-clamp-2 text-xs text-white/50">
                                  Prompt: &ldquo;{row.prompt_excerpt}&rdquo;
                                </p>
                              )}
                              <p className="mt-0.5 text-xs text-white/40">
                                {timeAgo(row.created_at)} · {restoreCountsLabel(row)}
                                {i === 0 && (
                                  <span className="ml-1.5 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                    Latest
                                  </span>
                                )}
                              </p>
                            </div>
                            <button
                              onClick={() => void handleDelete(row)}
                              className="rounded-md p-1.5 text-white/30 transition hover:bg-white/10 hover:text-white"
                              aria-label="Delete checkpoint"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {pendingRestore?.id === row.id ? (
                            <div className="mt-2.5 rounded-lg border border-white/15 bg-black p-3">
                              <p className="text-xs font-medium text-white">
                                Restore this version?
                              </p>
                              <p className="mt-1 text-xs leading-relaxed text-white/60">
                                {row.has_context
                                  ? `This will restore ${restoreCountsLabel(row)}. Anything created after this checkpoint will be rolled back.`
                                  : `This will restore ${restoreCountsLabel(row)} only. This checkpoint was saved before conversation and memory snapshots existed, so the chat and memory stay as they are.`}
                              </p>
                              <div className="mt-2.5 flex items-center gap-2">
                                <button
                                  onClick={() => void handleRestore(row)}
                                  disabled={restoring === row.id}
                                  className="flex items-center justify-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-black transition hover:bg-white/85 disabled:opacity-50"
                                >
                                  {restoring === row.id ? (
                                    <>
                                      <Spinner className="h-3.5 w-3.5 animate-spin" /> Restoring…
                                    </>
                                  ) : (
                                    <>
                                      <RotateCcw className="h-3.5 w-3.5" /> Restore
                                    </>
                                  )}
                                </button>
                                <button
                                  onClick={() => setPendingRestore(null)}
                                  disabled={restoring === row.id}
                                  className="rounded-lg px-3 py-2 text-xs font-medium text-white/60 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              onClick={() => setPendingRestore(row)}
                              disabled={restoring === row.id}
                              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/10 disabled:opacity-50"
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Restore this version
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-white/10 px-5 py-3">
              <p className="text-[11px] text-white/30">
                Restoring replaces your current files with the checkpoint snapshot.
                Checkpoints with a message and memory count also roll back the
                conversation and agent memory.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
