import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Folder, Search } from "lucide-react";

export type MentionProject = {
  id: string;
  name: string;
  slug: string | null;
  status: string;
  published: boolean;
  updated_at: string;
};

export function MentionDropdown({
  query,
  projects,
  onPick,
  onClose,
}: {
  query: string;
  projects: MentionProject[];
  onPick: (p: MentionProject) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const list = q ? projects.filter((p) => p.name.toLowerCase().includes(q)) : projects;
    return list.slice(0, 6);
  }, [query, projects]);

  useEffect(() => setSelected(0), [query]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!filtered.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelected((s) => (s + 1) % filtered.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelected((s) => (s - 1 + filtered.length) % filtered.length);
      } else if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        onPick(filtered[selected]);
      } else if (e.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handler, true);
    return () => document.removeEventListener("keydown", handler, true);
  }, [filtered, selected, onPick, onClose]);

  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", click);
    return () => document.removeEventListener("mousedown", click);
  }, [onClose]);

  return (
    <AnimatePresence>
      <motion.div
        ref={boxRef}
        initial={{ opacity: 0, y: 8, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.97 }}
        transition={{ duration: 0.15 }}
        className="absolute bottom-full left-0 z-50 mb-2 w-80 overflow-hidden rounded-xl border shadow-2xl backdrop-blur-xl"
        style={{ background: "rgba(30,30,58,0.97)", borderColor: "rgba(129,140,248,0.25)" }}
      >
        <div className="flex items-center gap-2 border-b px-3 py-2" style={{ borderColor: "rgba(129,140,248,0.15)" }}>
          <Search className="h-3.5 w-3.5 opacity-50" />
          <span className="text-[11px] font-medium uppercase tracking-wider opacity-60">
            Your projects
          </span>
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs opacity-50">No matching projects</div>
          ) : (
            filtered.map((p, i) => (
              <button
                key={p.id}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onPick(p);
                }}
                onMouseEnter={() => setSelected(i)}
                className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition ${
                  i === selected ? "bg-[#6366f1]/20" : "hover:bg-white/5"
                }`}
              >
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#818cf8]"
                  style={{ background: "rgba(99,102,241,0.15)" }}
                >
                  <Folder className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{p.name}</div>
                  <div className="text-[10px] opacity-50">
                    {p.published ? "Published · " : ""}
                    edited {new Date(p.updated_at).toLocaleDateString()}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
