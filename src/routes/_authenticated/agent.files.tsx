import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Upload,
  X,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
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
  addReferenceFile,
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
  const addRefFn = useServerFn(addReferenceFile);

  const [open, setOpen] = useState<FolderKey | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<Record<FolderKey, Entry[]>>({
    ".agents": [],
    entities: [],
    functions: [],
  });

  // "Add New" — a real reference-file form (name + content, or pick a text
  // file). Saved files land in the agent's memory store and appear in the
  // .agents folder immediately.
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newContent, setNewContent] = useState("");
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const [ent, fns, dot] = await Promise.all([
        entitiesFn({ data: { agentId } }) as Promise<{ name: string; rows: number }[]>,
        functionsFn() as Promise<{ name: string; kind: string; detail: string }[]>,
        dotAgentsFn({ data: { agentId } }) as Promise<{ name: string; detail: string }[]>,
      ]);
      setEntries({
        ".agents": dot.map((d) => ({ name: d.name, detail: d.detail })),
        entities: ent.map((e) => ({ name: e.name, detail: `${e.rows} rows` })),
        functions: fns.map((f) => ({ name: f.name, detail: `${f.kind} · ${f.detail}` })),
      });
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [agentId, entitiesFn, functionsFn, dotAgentsFn]);

  useEffect(() => {
    void load();
  }, [load]);

  const pickFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 20_000) {
      toast.error("That file is over 20 KB — reference files are text up to 20 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setNewName(file.name);
      setNewContent(String(reader.result ?? ""));
    };
    reader.onerror = () => toast.error("Could not read that file.");
    reader.readAsText(file);
  };

  const saveReference = async () => {
    const name = newName.trim();
    const content = newContent.trim();
    if (!name || !content) {
      toast.error("Give the file a name and some content first.");
      return;
    }
    setSaving(true);
    try {
      await addRefFn({ data: { agentId, name, content } });
      toast.success(`Added ${name} — your agent can reference it now.`);
      setShowAdd(false);
      setNewName("");
      setNewContent("");
      await load();
      setOpen(".agents");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the file.");
    } finally {
      setSaving(false);
    }
  };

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

  function downloadFolder(key: FolderKey, label: string) {
    const lines = entries[key].map((e) => (e.detail ? `${e.name} — ${e.detail}` : e.name));
    const blob = new Blob([`${label}\n${"=".repeat(label.length)}\n\n${lines.join("\n")}\n`], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${label}-index.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function folderMenu(f: (typeof FOLDERS)[number]) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            onClick={(e) => e.stopPropagation()}
            aria-label={`${f.label} actions`}
            className="rounded-md p-1 text-muted-foreground transition hover:bg-white/10 hover:text-foreground"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="bg-[#121822] border-white/10 text-foreground font-mono text-xs">
          <DropdownMenuItem onClick={() => toast.info("System folders can't be renamed.")}>
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => toast.info("System folders can't be deleted.")}>
            Delete
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => downloadFolder(f.key, f.label)}>
            Download index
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
          onClick={() => setShowAdd((v) => !v)}
          className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-mono font-semibold text-white transition hover:opacity-90 replit-run-btn"
        >
          {showAdd ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />} Add New
        </button>
      </div>

      {showAdd && (
        <div className="mb-5 rounded-xl border border-white/10 bg-[#0d1219] p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-xs font-mono font-semibold text-foreground">
              Add a reference file for your agent
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-mono text-foreground transition hover:bg-white/10"
            >
              <Upload className="h-3 w-3" /> Upload a text file
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.json,.csv,.log,text/plain"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
          </div>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="File name — e.g. brand-notes.md"
            className="mb-2 w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground/60 outline-none focus:border-primary/50"
          />
          <textarea
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Paste or type the file's content (up to 20 KB of text)…"
            rows={6}
            className="mb-3 w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground/60 outline-none focus:border-primary/50"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void saveReference()}
              disabled={saving}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-mono font-semibold text-white transition hover:opacity-90 disabled:opacity-50 replit-run-btn"
            >
              {saving && <Spinner className="h-3.5 w-3.5 animate-spin" />} Save file
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-mono text-foreground transition hover:bg-white/10"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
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
          <Spinner className="h-6 w-6 animate-spin text-primary" />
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
                {folderMenu(f)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

