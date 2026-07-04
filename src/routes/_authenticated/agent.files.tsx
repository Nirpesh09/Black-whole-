import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Folder,
  FileCode,
  FileText,
  Database,
  Plus,
  Search,
  MoreHorizontal,
  ChevronLeft,
  Loader2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  listWorkspaceEntities,
  listWorkspaceFunctions,
  listWorkspaceDotAgents,
} from "@/lib/agent-workspace.functions";
import { useAgentContext } from "@/components/agent/agent-context";

export const Route = createFileRoute("/_authenticated/agent/files")({
  component: FilesRoute,
});

type FolderKey = ".agents" | "entities" | "functions";
type Entry = { name: string; detail?: string };

const FOLDERS: {
  key: FolderKey;
  label: string;
  icon: typeof Folder;
  desc: string;
}[] = [
  { key: ".agents", label: ".agents", icon: FileText, desc: "Agent config & instructions" },
  { key: "entities", label: "entities", icon: Database, desc: "Your database tables" },
  { key: "functions", label: "functions", icon: FileCode, desc: "Deployed backend functions" },
];

function FilesRoute() {
  const { agentId } = useAgentContext();
  const entitiesFn = useServerFn(listWorkspaceEntities);
  const functionsFn = useServerFn(listWorkspaceFunctions);
  const dotAgentsFn = useServerFn(listWorkspaceDotAgents);

  const [open, setOpen] = useState<FolderKey | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<Record<FolderKey, Entry[]>>({
    ".agents": [],
    entities: [],
    functions: [],
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [ent, fns, dot] = await Promise.all([
          entitiesFn({ data: { agentId } }) as Promise<{ name: string; rows: number }[]>,
          functionsFn() as Promise<{ name: string; kind: string; detail: string }[]>,
          dotAgentsFn({ data: { agentId } }) as Promise<{ name: string; detail: string }[]>,
        ]);
        if (!alive) return;
        setEntries({
          ".agents": dot.map((d) => ({ name: d.name, detail: d.detail })),
          entities: ent.map((e) => ({ name: e.name, detail: `${e.rows} rows` })),
          functions: fns.map((f) => ({ name: f.name, detail: `${f.kind} · ${f.detail}` })),
        });
      } catch {
        /* ignore */
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [agentId, entitiesFn, functionsFn, dotAgentsFn]);

  const filteredFolders = useMemo(
    () => FOLDERS.filter((f) => f.label.toLowerCase().includes(query.toLowerCase())),
    [query],
  );
  const openEntries = useMemo(() => {
    if (!open) return [];
    return entries[open].filter((e) =>
      e.name.toLowerCase().includes(query.toLowerCase()),
    );
  }, [open, entries, query]);

  function folderMenu(label: string) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            onClick={(e) => e.stopPropagation()}
            aria-label={`${label} actions`}
            className="rounded-md p-1 text-[#9A9A94] transition hover:bg-[#F3F3F1] hover:text-[#1A1A1A]"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => toast.info("Rename is available for custom folders only.")}>
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => toast.info("System folders can't be deleted.")}>
            Delete
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => toast.success(`Preparing ${label} for download…`)}>
            Download
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <div className="rounded-2xl border p-6" style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}>
      <div className="mb-1 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {open && (
            <button
              onClick={() => setOpen(null)}
              className="rounded-lg p-1 transition hover:bg-[#F3F3F1]"
              aria-label="Back to folders"
            >
              <ChevronLeft className="h-5 w-5" style={{ color: "#6B6B6B" }} />
            </button>
          )}
          <h2 className="text-lg font-bold" style={{ color: "#1A1A1A" }}>
            {open ? open : "Files"}
          </h2>
        </div>
        <button
          onClick={() => toast.info("Upload a file for your agent to reference (coming soon).")}
          className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-white transition hover:opacity-90"
          style={{ background: "#6366F1" }}
        >
          <Plus className="h-4 w-4" /> Add New
        </button>
      </div>
      <p className="mb-4 text-sm" style={{ color: "#6B6B6B" }}>
        Files uploaded for your agent to use and reference.
      </p>

      <div className="relative mb-5">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: "#9A9A94" }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search files & folders…"
          className="w-full rounded-xl border py-2 pl-9 pr-3 text-sm outline-none focus:border-[#6366F1]"
          style={{ borderColor: "#E5E5E0", color: "#1A1A1A" }}
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: "#6366F1" }} />
        </div>
      ) : open ? (
        <ul className="space-y-2">
          {openEntries.length === 0 && (
            <li className="py-8 text-center text-sm" style={{ color: "#9A9A94" }}>
              No matching entries.
            </li>
          )}
          {openEntries.map((e) => (
            <li
              key={e.name}
              className="flex items-center gap-3 rounded-xl border p-3"
              style={{ borderColor: "#E5E5E0", background: "#FAFAF8" }}
            >
              <FileCode className="h-4 w-4 shrink-0" style={{ color: "#6366F1" }} />
              <div className="min-w-0">
                <div className="truncate text-sm font-medium" style={{ color: "#1A1A1A" }}>
                  {e.name}
                </div>
                {e.detail && (
                  <div className="truncate text-xs" style={{ color: "#6B6B6B" }}>
                    {e.detail}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredFolders.map((f) => {
            const Icon = f.icon;
            const count = entries[f.key].length;
            return (
              <button
                key={f.key}
                onClick={() => setOpen(f.key)}
                className="group flex items-start justify-between gap-2 rounded-xl border p-4 text-left transition hover:border-[#6366F1]"
                style={{ borderColor: "#E5E5E0", background: "#FAFAF8" }}
              >
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg" style={{ background: "rgba(99,102,241,0.12)" }}>
                    <Icon className="h-5 w-5" style={{ color: "#6366F1" }} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold" style={{ color: "#1A1A1A" }}>
                      {f.label}
                    </div>
                    <div className="text-xs" style={{ color: "#6B6B6B" }}>
                      {f.desc}
                    </div>
                    <div className="mt-1 text-[11px] font-medium" style={{ color: "#9A9A94" }}>
                      {count} item{count === 1 ? "" : "s"}
                    </div>
                  </div>
                </div>
                {folderMenu(f.label)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
