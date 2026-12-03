import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  X,
  Search,
  ChevronDown,
  ChevronRight,
  Terminal,
  FileCode,
  CloudUpload,
  Database,
  Sparkles,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

export type StepKind = "reasoning" | "command" | "file" | "deploy" | "search" | "data";
type Status = "running" | "done" | "error";

/**
 * Monochrome identity: every step kind renders in the same zinc-white on the
 * black panel — no colour washes, no gradients in the agent's panels. Status
 * is carried by the icon (spinner / check / cross), not by colour.
 * Consumed by both this log AND the AgentOrb tint (Part A).
 */
export const KIND_COLOR: Record<StepKind, string> = {
  reasoning: "#E4E4E7",
  search: "#E4E4E7",
  file: "#E4E4E7",
  deploy: "#E4E4E7",
  command: "#E4E4E7",
  data: "#E4E4E7",
};

// Error is a shared, deliberately loud gradient — errors must never blend in.
const ERROR_FROM = "#F97316";
const ERROR_TO = "#EF4444";

function hexA(hex: string, a: number) {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

// Map each REAL backend tool to a step kind + human label. Nothing here fires
// unless the AI SDK emits the corresponding real tool part over SSE.
const TOOL_MAP: Record<string, { kind: StepKind; label: string }> = {
  web_search: { kind: "search", label: "Searching the web" },
  check_site_online: { kind: "command", label: "Checking site status" },
  generate_website: { kind: "deploy", label: "Deploying generated site" },
  query_project_data: { kind: "data", label: "Reading project data" },
  create_automation: { kind: "file", label: "Creating automation" },
  run_automation: { kind: "deploy", label: "Running automation" },
};

function toolName(type: string) {
  return type.startsWith("tool-") ? type.slice(5) : type;
}

/** The active step kind for a running tool part — drives the AgentOrb tint. */
export function toolKind(type: string): StepKind {
  return TOOL_MAP[toolName(type)]?.kind ?? "command";
}

function firstLines(code: string, n = 4) {
  return code
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .slice(0, n)
    .join("\n");
}

type Step = {
  key: string;
  kind: StepKind;
  label: string;
  status: Status;
  detail?: string;
  error_text?: string;
  code_preview?: string;
};

export function ExecutionLog({
  parts,
  streaming,
}: {
  parts: AnyPart[];
  streaming: boolean;
  hasText?: boolean;
}) {
  const [openRows, setOpenRows] = useState<Record<string, boolean>>({});
  const [feedOpen, setFeedOpen] = useState(true);
  const [userToggledFeed, setUserToggledFeed] = useState(false);

  const classify = parts.find((p) => p.type === "data-classify");
  const toolParts = parts.filter((p) => typeof p.type === "string" && p.type.startsWith("tool-"));

  const steps: Step[] = [];

  if (classify) {
    steps.push({
      key: "classify",
      kind: "reasoning",
      // While the model is still streaming its first tokens this reads as live reasoning.
      label: streaming && toolParts.length === 0 ? "Reasoning" : "Classified your request",
      status: "done",
      detail: classify.data?.path,
    });
  }

  for (const p of toolParts) {
    const n = toolName(p.type);
    const meta = TOOL_MAP[n] ?? { kind: "command" as StepKind, label: n };
    const input = p.input ?? p.args ?? {};
    const output = p.output ?? {};
    const isError = p.state === "output-error" || output.error || output.online === false;
    const status: Status =
      p.state === "output-available" ? (isError ? "error" : "done") : "running";

    let detail: string | undefined;
    if (n === "web_search") detail = input.query;
    else if (n === "check_site_online") detail = input.url;
    else if (n === "generate_website") detail = input.prompt;
    else if (n === "query_project_data") detail = input.question ?? input.project_id;
    else if (n === "create_automation" || n === "run_automation")
      detail = input.name ?? input.automation_id;
    detail = detail ?? output.summary;

    const error_text = isError
      ? typeof output.error === "string"
        ? output.error
        : p.errorText || (output.online === false ? "Site is offline / unreachable" : "Step failed")
      : undefined;

    const code_preview =
      n === "generate_website" && typeof output.code === "string"
        ? firstLines(output.code)
        : undefined;

    steps.push({
      key: `${n}-${p.toolCallId ?? steps.length}`,
      kind: meta.kind,
      label: meta.label,
      status,
      detail: typeof detail === "string" ? detail : undefined,
      error_text,
      code_preview,
    });
  }

  const runningCount = steps.filter((s) => s.status === "running").length;
  const allDone = runningCount === 0 && !streaming;
  const errored = steps.some((s) => s.status === "error");

  const summary = errored
    ? "Completed with an issue"
    : runningCount > 1
      ? `Running ${runningCount} steps in parallel…`
      : runningCount === 1
        ? steps.find((s) => s.status === "running")!.label + "…"
        : allDone
          ? `Done · ${steps.length} step${steps.length > 1 ? "s" : ""}`
          : "Working…";

  // When the run settles, the steps pull up into the summary header — the
  // user can pull them down again; their own toggle is never overridden.
  useEffect(() => {
    if (allDone && !userToggledFeed) setFeedOpen(false);
  }, [allDone, userToggledFeed]);

  const toggleFeed = () => {
    setUserToggledFeed(true);
    setFeedOpen((v) => !v);
  };

  if (!classify && toolParts.length === 0) return null;

  return (
    <div
      className="mb-2 overflow-hidden rounded-xl border text-xs"
      style={{ borderColor: "rgba(255,255,255,0.1)", background: "#000000" }}
    >
      <button
        onClick={toggleFeed}
        className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors duration-200 hover:bg-white/5"
      >
        {allDone && !errored ? (
          <Check className="h-3.5 w-3.5 shrink-0" style={{ color: "#34D399" }} />
        ) : errored && allDone ? (
          <X className="h-3.5 w-3.5 shrink-0" style={{ color: ERROR_TO }} />
        ) : (
          <Spinner className="h-3.5 w-3.5 shrink-0 animate-spin" style={{ color: "#E4E4E7" }} />
        )}
        <span className="flex-1 font-medium" style={{ color: "#F4F4F5" }}>
          {summary}
        </span>
        {feedOpen ? (
          <ChevronDown className="h-3.5 w-3.5" style={{ color: "#71717A" }} />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" style={{ color: "#71717A" }} />
        )}
      </button>

      <AnimatePresence initial={false}>
        {feedOpen && (
          <motion.ol
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="space-y-1 border-t p-1.5"
            style={{ borderColor: "rgba(255,255,255,0.08)", overflow: "hidden" }}
          >
            {/* Each real step animates independently and visibly stacks. */}
            {steps.map((s) => {
              const expandable = !!s.detail || !!s.code_preview || !!s.error_text;
              // Errors force themselves open — they must be noticeable, not hidden.
              const isOpen = openRows[s.key] ?? (s.status === "running" || s.status === "error");
              const accent = s.status === "error" ? ERROR_TO : KIND_COLOR[s.kind];
              return (
                <motion.li
                  key={s.key}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={
                    s.status === "error"
                      ? { opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] }
                      : { opacity: 1, y: 0 }
                  }
                  transition={
                    s.status === "error"
                      ? { x: { duration: 0.4, ease: "easeInOut" }, default: { duration: 0.2 } }
                      : { duration: 0.2, ease: "easeOut" }
                  }
                  className="rounded-lg border-l-2"
                  style={{
                    background: s.status === "error" ? hexA(ERROR_FROM, 0.08) : "#09090B",
                    borderColor: accent,
                  }}
                >
                  <button
                    onClick={() =>
                      expandable && setOpenRows((prev) => ({ ...prev, [s.key]: !isOpen }))
                    }
                    className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left ${
                      expandable ? "hover:bg-white/5" : "cursor-default"
                    }`}
                  >
                    <StepAnimation kind={s.kind} status={s.status} />
                    <span className="flex-1 truncate" style={{ color: "#F4F4F5" }}>
                      {s.label}
                    </span>
                    {s.status === "running" && (
                      <span
                        className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold"
                        style={{ background: hexA(accent, 0.14), color: accent }}
                      >
                        Running
                      </span>
                    )}
                    {expandable && (
                      <span className="shrink-0">
                        {isOpen ? (
                          <ChevronDown className="h-3 w-3" style={{ color: "#52525B" }} />
                        ) : (
                          <ChevronRight className="h-3 w-3" style={{ color: "#52525B" }} />
                        )}
                      </span>
                    )}
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && expandable && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: "easeOut" }}
                        className="space-y-1.5 px-3 pb-2"
                        style={{ overflow: "hidden" }}
                      >
                        {/* Real error text — loud, no fade, always shown for failed steps. */}
                        {s.error_text && (
                          <div
                            className="rounded-md px-2 py-1 font-mono text-[11px] font-medium"
                            style={{
                              background: hexA(ERROR_TO, 0.12),
                              color: "#FCA5A5",
                              border: `1px solid ${hexA(ERROR_TO, 0.4)}`,
                            }}
                          >
                            {s.error_text}
                          </div>
                        )}
                        {s.detail && s.status !== "error" && (
                          <div
                            className="rounded-md px-2 py-1 font-mono text-[11px]"
                            style={{ background: "rgba(255,255,255,0.05)", color: "#A1A1AA" }}
                          >
                            {s.detail}
                          </div>
                        )}
                        {s.code_preview && <CodePreview code={s.code_preview} accent={accent} />}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.li>
              );
            })}
          </motion.ol>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- Per-kind animated treatments (only animate while running) ---------- */

function StepAnimation({ kind, status }: { kind: StepKind; status: Status }) {
  const running = status === "running";
  const color = status === "error" ? ERROR_TO : KIND_COLOR[kind];

  const badge = (
    <span
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
      style={{ background: hexA(color, 0.12), color }}
    >
      {kind}
    </span>
  );

  if (status === "error")
    return (
      <span className="flex items-center gap-1.5">
        <X className="h-3.5 w-3.5" style={{ color: ERROR_TO }} />
        {badge}
      </span>
    );

  if (!running)
    return (
      <span className="flex items-center gap-1.5">
        <Check className="h-3.5 w-3.5" style={{ color: "#34D399" }} />
        {badge}
      </span>
    );

  // Running: kind-specific animation, each in its own saturated colour.
  let icon: React.ReactNode;
  switch (kind) {
    case "reasoning":
      icon = <ReasoningDots color={color} />;
      break;
    case "search":
      icon = <SearchScan color={color} />;
      break;
    case "file":
      icon = <FileWriting color={color} />;
      break;
    case "deploy":
      icon = <DeployBars color={color} />;
      break;
    case "command":
      icon = <TerminalCursor color={color} />;
      break;
    case "data":
      icon = <DataPulse color={color} />;
      break;
    default:
      icon = <Spinner className="h-3.5 w-3.5 animate-spin" style={{ color }} />;
  }
  return (
    <span className="flex items-center gap-1.5">
      {icon}
      {badge}
    </span>
  );
}

function ReasoningDots({ color }: { color: string }) {
  // Glow travels dot-to-dot rather than every dot pulsing statically.
  return (
    <span className="flex items-center gap-0.5">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="inline-block h-1.5 w-1.5 rounded-full"
          style={{ background: color }}
          animate={{
            opacity: [0.25, 1, 0.25],
            scale: [0.85, 1.25, 0.85],
            boxShadow: [`0 0 0px ${color}`, `0 0 7px ${color}`, `0 0 0px ${color}`],
          }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.28, ease: "easeInOut" }}
        />
      ))}
    </span>
  );
}

function SearchScan({ color }: { color: string }) {
  return (
    <span className="relative inline-flex h-4 w-4 items-center justify-center overflow-hidden">
      <Search className="h-3.5 w-3.5" style={{ color }} />
      <motion.span
        className="absolute inset-x-0 h-[2px]"
        style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }}
        animate={{ top: ["8%", "92%", "8%"] }}
        transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
      />
    </span>
  );
}

function FileWriting({ color }: { color: string }) {
  // Typewriter-style caret sweeping across the document.
  return (
    <span className="relative inline-flex h-4 w-4 items-center justify-center">
      <FileCode className="h-3.5 w-3.5" style={{ color }} />
      <motion.span
        className="absolute bottom-[3px] left-[4px] h-[1.5px]"
        style={{ background: color }}
        animate={{ width: [1, 8, 1] }}
        transition={{ duration: 0.85, repeat: Infinity, ease: "easeInOut" }}
      />
    </span>
  );
}

function DeployBars({ color }: { color: string }) {
  // Ascending build-progress bars.
  return (
    <span className="relative inline-flex h-4 w-4 items-end justify-center gap-[2px]">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="w-[2px] rounded-sm"
          style={{ background: color }}
          animate={{ height: ["25%", "90%", "25%"] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15, ease: "easeInOut" }}
        />
      ))}
    </span>
  );
}

function TerminalCursor({ color }: { color: string }) {
  return (
    <span className="relative inline-flex h-4 w-4 items-center justify-center">
      <Terminal className="h-3.5 w-3.5" style={{ color: "#A1A1AA" }} />
      <motion.span
        className="absolute bottom-[4px] right-[3px] h-[5px] w-[3px]"
        style={{ background: color, boxShadow: `0 0 5px ${color}` }}
        animate={{ opacity: [1, 0, 1] }}
        transition={{ duration: 0.7, repeat: Infinity, ease: "linear" }}
      />
    </span>
  );
}

function DataPulse({ color }: { color: string }) {
  return (
    <span className="relative inline-flex h-4 w-4 items-center justify-center">
      <Database className="h-3.5 w-3.5" style={{ color }} />
      <motion.span
        className="absolute inset-0 rounded-full"
        style={{ boxShadow: `0 0 0 0 ${color}` }}
        animate={{ boxShadow: [`0 0 0 0 ${hexA(color, 0.5)}`, `0 0 0 5px ${hexA(color, 0)}`] }}
        transition={{ duration: 1.1, repeat: Infinity, ease: "easeOut" }}
      />
    </span>
  );
}

function CloudDeploying() {
  return (
    <span className="relative inline-flex h-4 w-4 items-center justify-center">
      <CloudUpload className="h-3.5 w-3.5" style={{ color: KIND_COLOR.deploy }} />
      <Sparkles className="absolute h-2 w-2" style={{ color: KIND_COLOR.deploy }} />
    </span>
  );
}
// Kept exported-safe reference so tree-shaking doesn't warn on the icon import.
void CloudDeploying;

function CodePreview({ code, accent }: { code: string; accent: string }) {
  return (
    <motion.pre
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="overflow-x-auto rounded-md p-2 text-[10px] leading-relaxed text-white"
      style={{ background: "#000000", border: "1px solid rgba(255,255,255,0.1)", borderLeft: `2px solid ${accent}` }}
    >
      <code>{code}</code>
    </motion.pre>
  );
}
