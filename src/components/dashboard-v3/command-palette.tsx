import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useNavigate } from "@tanstack/react-router";
import { Search, CornerDownLeft, Sparkles, BookOpen, Flag, Plus } from "lucide-react";
import { projectTitle } from "@/lib/safe-preview";
import type { SidebarProject } from "@/components/dashboard-shell/DashboardSidebar";
import { navGroups } from "./app-shared";
import { cn } from "@/lib/utils";

/** Open the palette from anywhere (e.g. sidebar search button). */
export function openCommandPalette() {
  window.dispatchEvent(new CustomEvent("bw:open-palette"));
}

type Entry = {
  title: string;
  desc: string;
  icon: ReactNode;
  kbd?: string;
  group: string;
  run: () => void;
};

/**
 * Raycast-style command palette (21st.dev Rafael Porto pattern, adapted).
 * ⌘K / Ctrl+K to toggle, arrows + enter to run, esc to close.
 */
export function CommandPalette({ projects }: { projects?: SidebarProject[] } = {}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("bw:open-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("bw:open-palette", onOpen);
    };
  }, []);

  const entries: Entry[] = useMemo(() => {
    const nav: Entry[] = navGroups.flatMap((g) =>
      (g.items ?? []).map((item) => ({
        title: item.title,
        desc: `Go to ${g.label ?? "page"}`,
        icon: item.icon,
        group: "Navigation",
        run: () => navigate({ to: item.path }),
      })),
    );
    const actions: Entry[] = [
      {
        title: "New build",
        desc: "Start building with the agent",
        icon: <Sparkles className="size-4" />,
        kbd: "↵",
        group: "Actions",
        run: () => navigate({ to: "/agent" }),
      },
      {
        title: "New project",
        desc: "Describe an idea, get a website",
        icon: <Plus className="size-4" />,
        group: "Actions",
        run: () => navigate({ to: "/agent" }),
      },
      {
        title: "Open docs",
        desc: "Guides and references",
        icon: <BookOpen className="size-4" />,
        group: "Actions",
        run: () => navigate({ to: "/docs" }),
      },
      {
        title: "Report an issue",
        desc: "Tell us what's broken",
        icon: <Flag className="size-4" />,
        group: "Actions",
        run: () => navigate({ to: "/issue" }),
      },
    ];
    const matches: Entry[] = (projects ?? []).map((p) => ({
      title: projectTitle(p),
      desc: "Open workspace",
      icon: <BookOpen className="size-4" />,
      group: "Projects",
      run: () => navigate({ to: "/workspace/$projectId", params: { projectId: p.id } }),
    }));
    return [...nav, ...actions, ...matches];
  }, [navigate, projects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) => e.title.toLowerCase().includes(q) || e.desc.toLowerCase().includes(q),
    );
  }, [entries, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
      const t = window.setTimeout(() => inputRef.current?.focus(), 40);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${activeIdx}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIdx]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      const entry = filtered[activeIdx];
      if (entry) {
        setOpen(false);
        entry.run();
      }
    }
  };

  const rows = useMemo(() => {
    const out: ({ kind: "header"; name: string } | { kind: "row"; entry: Entry; idx: number })[] =
      [];
    let last = "";
    filtered.forEach((entry, idx) => {
      if (entry.group !== last) {
        last = entry.group;
        out.push({ kind: "header", name: entry.group });
      }
      out.push({ kind: "row", entry, idx });
    });
    return out;
  }, [filtered]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.15 }}
          className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -14 }}
            transition={
              reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 36 }
            }
            className="mx-auto mt-[14vh] w-[min(640px,92vw)] overflow-hidden rounded-2xl border border-white/10 bg-[#141416] shadow-2xl shadow-black/70"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
              <Search className="size-4 shrink-0 text-zinc-500" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Search pages and actions…"
                className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-600 outline-none"
                aria-label="Search commands"
              />
              <kbd className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500">
                ESC
              </kbd>
            </div>
            <div ref={listRef} className="max-h-[320px] overflow-y-auto p-2">
              {rows.map((row, i) =>
                row.kind === "header" ? (
                  <div
                    key={`h-${row.name}-${i}`}
                    className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500"
                  >
                    {row.name}
                  </div>
                ) : (
                  <button
                    key={`${row.entry.title}-${i}`}
                    data-idx={row.idx}
                    onClick={() => {
                      setOpen(false);
                      row.entry.run();
                    }}
                    onMouseEnter={() => setActiveIdx(row.idx)}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left",
                      row.idx === activeIdx ? "bg-indigo-500/[0.16] text-white" : "text-zinc-300",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-lg [&>svg]:size-4",
                        row.idx === activeIdx
                          ? "bg-indigo-500/20 text-indigo-300"
                          : "bg-white/5 text-zinc-500",
                      )}
                    >
                      {row.entry.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{row.entry.title}</span>
                      <span className="block truncate text-xs text-zinc-500">{row.entry.desc}</span>
                    </span>
                    {row.entry.kbd && (
                      <kbd className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-500">
                        {row.entry.kbd}
                      </kbd>
                    )}
                  </button>
                ),
              )}
              {filtered.length === 0 && (
                <div className="px-4 py-10 text-center text-sm text-zinc-500">
                  No results for “{query}”
                </div>
              )}
            </div>
            <div className="flex items-center gap-4 border-t border-white/10 px-4 py-2.5 text-[11px] text-zinc-500">
              <span className="flex items-center gap-1.5">
                <kbd className="rounded border border-white/10 bg-white/5 px-1">↑↓</kbd>
                navigate
              </span>
              <span className="flex items-center gap-1.5">
                <CornerDownLeft className="size-3" /> select
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="rounded border border-white/10 bg-white/5 px-1">esc</kbd>
                close
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
