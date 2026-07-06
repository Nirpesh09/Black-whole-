import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  X,
  Loader2,
  Search,
  Globe,
  Wrench,
  ChevronDown,
  ChevronRight,
  Brain,
  Terminal,
  FileCode,
  CloudUpload,
  Database,
} from "lucide-react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

type Kind = "reasoning" | "command" | "file" | "deploy" | "search" | "data";
type Status = "running" | "done" | "error";

// Map each REAL backend tool to a step kind + human label. Nothing here fires
// unless the AI SDK emits the corresponding real tool part over SSE.
const TOOL_MAP: Record<string, { kind: Kind; label: string }> = {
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

function firstLines(code: string, n = 4) {
  return code
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .slice(0, n)
    .join("\n");
}

type Step = {
  key: string;
  kind: Kind;
  label: string;
  status: Status;
  detail?: string;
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

  const classify = parts.find((p) => p.type === "data-classify");
  const toolParts = parts.filter(
    (p) => typeof p.type === "string" && p.type.startsWith("tool-"),
  );

  if (!classify && toolParts.length === 0) return null;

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
    const meta = TOOL_MAP[n] ?? { kind: "command" as Kind, label: n };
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

  return (
    <div
      className="mb-2 overflow-hidden rounded-xl border text-xs"
      style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}
    >
      <button
        onClick={() => setFeedOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors duration-200 hover:bg-[#F3F3F1]"
      >
        {allDone && !errored ? (
          <Check className="h-3.5 w-3.5 shrink-0" style={{ color: "#16A34A" }} />
        ) : errored && allDone ? (
          <X className="h-3.5 w-3.5 shrink-0" style={{ color: "#DC2626" }} />
        ) : (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" style={{ color: "#6366F1" }} />
        )}
        <span className="flex-1 font-medium" style={{ color: "#1A1A1A" }}>
          {summary}
        </span>
        {feedOpen ? (
          <ChevronDown className="h-3.5 w-3.5" style={{ color: "#6B6B6B" }} />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" style={{ color: "#6B6B6B" }} />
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
            style={{ borderColor: "#E5E5E0", overflow: "hidden" }}
          >
            {/* Each real step animates independently and visibly stacks. */}
            {steps.map((s) => {
              const expandable = !!s.detail || !!s.code_preview;
              const isOpen = openRows[s.key] ?? s.status === "running";
              return (
                <motion.li
                  key={s.key}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className="rounded-lg"
                  style={{ background: "#FAFAF8" }}
                >
                  <button
                    onClick={() =>
                      expandable && setOpenRows((prev) => ({ ...prev, [s.key]: !isOpen }))
                    }
                    className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left ${
                      expandable ? "hover:bg-[#F3F3F1]" : "cursor-default"
                    }`}
                  >
                    <StepAnimation kind={s.kind} status={s.status} />
                    <span className="flex-1 truncate" style={{ color: "#1A1A1A" }}>
                      {s.label}
                    </span>
                    {s.status === "running" && (
                      <span
                        className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold"
                        style={{ background: "rgba(217,119,6,0.12)", color: "#D97706" }}
                      >
                        Running
                      </span>
                    )}
                    {expandable && (
                      <span className="shrink-0">
                        {isOpen ? (
                          <ChevronDown className="h-3 w-3" style={{ color: "#9A9A94" }} />
                        ) : (
                          <ChevronRight className="h-3 w-3" style={{ color: "#9A9A94" }} />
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
                        {s.detail && (
                          <div
                            className="rounded-md px-2 py-1 font-mono text-[11px]"
                            style={{ background: "#F3F3F1", color: "#6B6B6B" }}
                          >
                            {s.detail}
                          </div>
                        )}
                        {s.code_preview && <CodePreview code={s.code_preview} />}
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

function StepAnimation({ kind, status }: { kind: Kind; status: Status }) {
  const running = status === "running";

  const badge = (
    <span
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
      style={{ background: "rgba(99,102,241,0.1)", color: "#6366F1" }}
    >
      {kind}
    </span>
  );

  if (status === "error")
    return (
      <span className="flex items-center gap-1.5">
        <X className="h-3.5 w-3.5" style={{ color: "#DC2626" }} />
        {badge}
      </span>
    );

  if (!running)
    return (
      <span className="flex items-center gap-1.5">
        <Check className="h-3.5 w-3.5" style={{ color: "#16A34A" }} />
        {badge}
      </span>
    );

  // Running: kind-specific animation.
  let icon: React.ReactNode;
  switch (kind) {
    case "reasoning":
      icon = <ReasoningDots />;
      break;
    case "search":
      icon = <SearchScan />;
      break;
    case "file":
      icon = <FileWriting />;
      break;
    case "deploy":
      icon = <CloudDeploying />;
      break;
    case "command":
      icon = <TerminalCursor />;
      break;
    default:
      icon = <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: "#6366F1" }} />;
  }
  return (
    <span className="flex items-center gap-1.5">
      {icon}
      {badge}
    </span>
  );
}

function ReasoningDots() {
  return (
    <span className="flex items-center gap-0.5">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="inline-block h-1.5 w-1.5 rounded-full"
          style={{ background: "#6366F1" }}
          animate={{ opacity: [0.25, 1, 0.25], boxShadow: ["0 0 0px #6366F1", "0 0 6px #6366F1", "0 0 0px #6366F1"] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.4, ease: "easeInOut" }}
        />
      ))}
    </span>
  );
}

function SearchScan() {
  return (
    <span className="relative inline-flex h-4 w-4 items-center justify-center overflow-hidden">
      <Search className="h-3.5 w-3.5" style={{ color: "#6366F1" }} />
      <motion.span
        className="absolute inset-x-0 h-[1.5px]"
        style={{ background: "linear-gradient(90deg, transparent, #6366F1, transparent)" }}
        animate={{ top: ["10%", "90%", "10%"] }}
        transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
      />
    </span>
  );
}

function FileWriting() {
  return (
    <span className="relative inline-flex h-4 w-4 items-center justify-center">
      <FileCode className="h-3.5 w-3.5" style={{ color: "#6366F1" }} />
      <motion.span
        className="absolute bottom-[3px] left-[4px] h-[1.5px]"
        style={{ background: "#6366F1" }}
        animate={{ width: [2, 7, 2] }}
        transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}
      />
    </span>
  );
}

function CloudDeploying() {
  return (
    <span className="relative inline-flex h-4 w-4 items-center justify-center">
      <CloudUpload className="h-3.5 w-3.5" style={{ color: "#6366F1" }} />
      <motion.span
        className="absolute left-1/2 h-1 w-[1.5px] -translate-x-1/2"
        style={{ background: "#6366F1" }}
        animate={{ y: [3, -3, 3], opacity: [0, 1, 0] }}
        transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}
      />
    </span>
  );
}

function TerminalCursor() {
  return (
    <span className="relative inline-flex h-4 w-4 items-center justify-center">
      <Terminal className="h-3.5 w-3.5" style={{ color: "#6366F1" }} />
      <motion.span
        className="absolute bottom-[4px] right-[3px] h-[5px] w-[3px]"
        style={{ background: "#6366F1" }}
        animate={{ opacity: [1, 0, 1] }}
        transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
      />
    </span>
  );
}

function CodePreview({ code }: { code: string }) {
  return (
    <motion.pre
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="overflow-x-auto rounded-md p-2 text-[10px] leading-relaxed text-white"
      style={{ background: "rgba(26,26,26,0.92)" }}
    >
      <code>{code}</code>
    </motion.pre>
  );
}

// Keep icons referenced (tree-shake guard for named imports used conditionally).
export const _ExecIcons = { Globe, Wrench, Brain, Database };
