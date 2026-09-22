import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { V, timeAgo } from "./v0-theme";

export type TableProject = {
  id: string;
  title: string;
  status: string | null;
  published: boolean | null;
  updated_at: string | null;
};

type SortKey = "title" | "status" | "updated_at";
type Filter = "all" | "published" | "draft";
const PAGE_SIZE = 8;

export function ProjectsTable({ projects, loading }: { projects: TableProject[]; loading: boolean }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("updated_at");
  const [asc, setAsc] = useState(false);
  const [page, setPage] = useState(0);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = projects.filter((p) => {
      if (filter === "published" && !p.published) return false;
      if (filter === "draft" && p.published) return false;
      return !q || p.title.toLowerCase().includes(q);
    });
    const sorted = [...filtered].sort((a, b) => {
      let diff = 0;
      if (sortKey === "title") diff = a.title.localeCompare(b.title);
      else if (sortKey === "status") diff = Number(!!a.published) - Number(!!b.published);
      else diff = new Date(a.updated_at ?? 0).getTime() - new Date(b.updated_at ?? 0).getTime();
      return asc ? diff : -diff;
    });
    return sorted;
  }, [projects, query, filter, sortKey, asc]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pageCount - 1);
  const visible = rows.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);

  function sortBy(key: SortKey) {
    if (key === sortKey) setAsc((v) => !v);
    else {
      setSortKey(key);
      setAsc(key === "title");
    }
    setPage(0);
  }

  return (
    <section className="dash-glass rounded-2xl p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold tracking-[-0.02em]" style={{ color: V.text }}>
            All projects
          </h3>
          <p className="text-[12px]" style={{ color: V.faint }}>
            {rows.length} of {projects.length} shown
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label
            className="flex items-center gap-2 rounded-lg px-3 py-1.5"
            style={{ background: V.panelStrong, border: `1px solid ${V.border}` }}
          >
            <Search className="h-3.5 w-3.5" style={{ color: V.faint }} />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search projects"
              className="w-40 bg-transparent text-[12.5px] outline-none"
              style={{ color: V.text }}
            />
          </label>
          <div className="flex rounded-lg p-0.5" style={{ background: V.panelStrong }}>
            {(["all", "published", "draft"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setFilter(f);
                  setPage(0);
                }}
                className="rounded-md px-2.5 py-1 text-[11.5px] font-medium capitalize transition"
                style={filter === f ? { background: V.panelHover, color: V.text } : { color: V.faint }}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left">
          <thead>
            <tr style={{ color: V.faint }}>
              {([
                ["title", "Project"],
                ["status", "Status"],
                ["updated_at", "Last updated"],
              ] as [SortKey, string][]).map(([key, label]) => (
                <th key={key} className="pb-2 text-[11px] font-semibold uppercase tracking-[0.12em]">
                  <button
                    type="button"
                    onClick={() => sortBy(key)}
                    className="flex items-center gap-1.5 transition hover:opacity-80"
                    style={{ color: sortKey === key ? V.text : V.faint }}
                  >
                    {label}
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
              ))}
              <th className="pb-2" />
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {visible.map((p) => (
                <motion.tr
                  key={p.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="border-t"
                  style={{ borderColor: V.border }}
                >
                  <td className="py-2.5 pr-3">
                    <span className="text-[13.5px] font-medium" style={{ color: V.text }}>
                      {p.title}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        background: V.panelStrong,
                        color: p.published ? V.emerald : V.amber,
                      }}
                    >
                      {p.published ? "Published" : p.status || "Draft"}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-[12.5px]" style={{ color: V.muted }}>
                    {timeAgo(p.updated_at)}
                  </td>
                  <td className="py-2.5 text-right">
                    <Link
                      to="/workspace/$projectId"
                      params={{ projectId: p.id }}
                      className="text-[12px] font-medium"
                      style={{ color: V.indigo }}
                    >
                      Open
                    </Link>
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
          </tbody>
        </table>
      </div>

      {!loading && rows.length === 0 && (
        <p className="py-8 text-center text-[13px]" style={{ color: V.faint }}>
          No projects match that search.
        </p>
      )}

      {pageCount > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <p className="text-[12px]" style={{ color: V.faint }}>
            Page {current + 1} of {pageCount}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage(Math.max(0, current - 1))}
              disabled={current === 0}
              className="grid h-8 w-8 place-items-center rounded-lg disabled:opacity-40"
              style={{ background: V.panelStrong, color: V.muted }}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setPage(Math.min(pageCount - 1, current + 1))}
              disabled={current >= pageCount - 1}
              className="grid h-8 w-8 place-items-center rounded-lg disabled:opacity-40"
              style={{ background: V.panelStrong, color: V.muted }}
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
