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
            className="rounded-md p-1 text-muted-foreground transition hover:bg-white/10 hover:text-foreground"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="bg-[#121822] border-white/10 text-foreground font-mono text-xs">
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
    <div className="replit-panel rounded-2xl border border-white/10 p-6">
      <div className="mb-1 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {open && (
            <button
              onClick={() => setOpen(null)}
              className="rounded-lg p-1 transition hover:bg-white/10 text-muted-foreground hover:text-foreground"
              aria-label="Back to folders"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          <h2 className="text-lg font-bold font-display text-foreground">
            {open ? open : "Files & Storage"}
          </h2>
        </div>
        <button
          onClick={() => toast.info("Upload a file for your agent to reference (coming soon).")}
          className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-mono font-semibold text-white transition hover:opacity-90 replit-run-btn"
        >
          <Plus className="h-3.5 w-3.5" /> Add New
        </button>
      </div>
      <p className="mb-4 text-xs font-mono text-muted-foreground">
        Workspace entities, backend functions, and system configurations available to Superagent.
      </p>

      <div className="relative mb-5">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search files, tables & functions…"
          className="w-full rounded-xl border border-white/10 bg-black/40 py-2 pl-9 pr-3 text-xs font-mono text-foreground placeholder:text-muted-foreground/60 outline-none focus:border-primary/50"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : open ? (
        <ul className="space-y-2">
          {openEntries.length === 0 && (
            <li className="py-8 text-center text-xs font-mono text-muted-foreground">
              No matching entries found.
            </li>
          )}
          {openEntries.map((e) => (
            <li
              key={e.name}
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0d1219] p-3 transition hover:border-primary/30"
            >
              <FileCode className="h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <div className="truncate text-xs font-mono font-medium text-foreground">
                  {e.name}
                </div>
                {e.detail && (
                  <div className="truncate text-[11px] font-mono text-muted-foreground">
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
                className="replit-card group flex items-start justify-between gap-2 rounded-xl p-4 text-left border border-white/10"
              >
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5 text-primary group-hover:bg-primary/20">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-xs text-foreground group-hover:text-primary transition-colors">
                      {f.label}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {f.desc}
                    </div>
                    <div className="mt-1 text-[10px] font-mono text-primary/80">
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

