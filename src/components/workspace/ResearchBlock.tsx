// ---------------------------------------------------------------------------
// ResearchBlock — the run's real web research, shown as its own block.
//
// High/Max research used to stream only as reasoning deltas, which the
// client merges into the single "Thought process" block with the thinking
// text — so the research was never visible as its own block, and when no
// provider answered there was nothing to see at all. The server now also
// streams a structured data-research part; this renders it as a second
// expandable block next to the thinking: real source URLs when search
// worked, an explicit "no live sources" note when it did not.
//
// Renders nothing when the run produced no research part — never fabricated.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronRight, Globe } from "lucide-react";
import { latestResearchData } from "@/lib/agent-message-parts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

type ResearchResult = { title?: string; url?: string; snippet?: string };
type ResearchFinding = {
  query?: string;
  provider?: string;
  results?: ResearchResult[];
};
type ResearchData = {
  sourcesFound?: boolean;
  note?: string | null;
  findings?: ResearchFinding[];
};

export function ResearchBlock({
  parts,
  streaming,
}: {
  parts: AnyPart[];
  streaming: boolean;
}) {
  const data = latestResearchData(parts) as ResearchData | null;
  const [open, setOpen] = useState(streaming);
  const [userToggled, setUserToggled] = useState(false);

  // Auto-open while research streams in; auto-collapse once the run moves
  // on — unless the user explicitly expanded/collapsed it themselves.
  useEffect(() => {
    if (!userToggled) setOpen(streaming);
  }, [streaming, userToggled]);

  if (!data) return null;

  const findings = Array.isArray(data.findings) ? data.findings : [];
  const sources = findings.flatMap((f) => (Array.isArray(f.results) ? f.results : []));
  const withUrl = sources.filter((r) => typeof r?.url === "string" && r.url.length > 0);

  const toggle = () => {
    setUserToggled(true);
    setOpen((v) => !v);
  };

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="group flex w-full items-center gap-2 px-0 py-1 text-left"
      >
        <span className="agent-brain" data-live={streaming ? "true" : "false"} aria-hidden="true">
          <Globe className="h-3.5 w-3.5" />
        </span>
        <span className="text-[12.5px] font-medium text-muted-foreground group-hover:text-foreground">
          {data.sourcesFound
            ? `Research — ${withUrl.length} source${withUrl.length === 1 ? "" : "s"}`
            : "Research — no live sources"}
        </span>
        <span className="ml-auto text-muted-foreground transition-transform group-hover:text-foreground">
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="agent-rail ml-[7px] mt-0.5 mb-1 pl-3.5">
              <div className="space-y-2 text-[13px] leading-[1.7] text-muted-foreground">
                {data.sourcesFound ? (
                  findings.map((f, i) => (
                    <div key={`${f.query ?? ""}-${i}`}>
                      {f.query ? (
                        <p className="font-medium text-foreground">{f.query}</p>
                      ) : null}
                      <ul className="list-none space-y-0.5">
                        {(f.results ?? []).map((r, j) =>
                          typeof r?.url === "string" && r.url ? (
                            <li key={`${r.url}-${j}`} className="truncate">
                              <a
                                href={r.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-foreground underline decoration-muted-foreground/50 underline-offset-2 hover:decoration-foreground"
                              >
                                {r.title || r.url}
                              </a>
                            </li>
                          ) : null,
                        )}
                      </ul>
                    </div>
                  ))
                ) : (
                  <p className="whitespace-pre-wrap">
                    {data.note ??
                      "Live web research returned no usable sources for this request — building from the request alone, no invented sources."}
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
