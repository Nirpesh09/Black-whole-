import { useState } from "react";
import {
  Check,
  X,
  Loader2,
  Search,
  Globe,
  Sparkles,
  Wrench,
  ChevronDown,
  ChevronRight,
  Brain,
  Terminal,
  FileCode,
  Rocket,
  Database,
} from "lucide-react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

type Kind = "skill" | "command" | "file" | "deploy" | "search" | "data";
type Status = "running" | "done" | "error";

const KIND_ICON: Record<Kind, typeof Wrench> = {
  skill: Brain,
  command: Terminal,
  file: FileCode,
  deploy: Rocket,
  search: Search,
  data: Database,
};

// Map each REAL backend tool to a step kind + human label.
const TOOL_MAP: Record<string, { kind: Kind; label: string; icon: typeof Wrench }> = {
  web_search: { kind: "search", label: "Searching the web", icon: Search },
  check_site_online: { kind: "command", label: "Checking site status", icon: Globe },
  generate_website: { kind: "deploy", label: "Deploy generated site", icon: Rocket },
  query_project_data: { kind: "data", label: "Reading project data", icon: Database },
  create_automation: { kind: "file", label: "Creating automation", icon: Wrench },
  run_automation: { kind: "deploy", label: "Running automation", icon: Wrench },
};

function toolName(type: string) {
  return type.startsWith("tool-") ? type.slice(5) : type;
}

function firstLines(code: string, n = 3) {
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
  icon: typeof Wrench;
  status: Status;
  detail?: string;
  code_preview?: string;
};

/**
 * Live, granular execution feed (Base44 SuperAgent style). Every row maps to a
 * REAL backend event: the data-classify part and each tool part's own state.
 * Multiple tool parts can be "Running" at the same time (parallel tool calls) —
 * each row renders and collapses independently.
 */
export function ExecutionLog({
  parts,
  streaming,
  hasText,
}: {
  parts: AnyPart[];
  streaming: boolean;
  hasText: boolean;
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
      kind: "skill",
      label: "Classifying your request",
      icon: Brain,
      status: "done",
      detail: classify.data?.path,
    });
  }

  for (const p of toolParts) {
    const n = toolName(p.type);
    const meta = TOOL_MAP[n] ?? { kind: "command" as Kind, label: n, icon: Wrench };
    const input = p.input ?? p.args ?? {};
    const output = p.output ?? {};
    const isError =
      p.state === "output-error" || output.error || output.online === false;
    const status: Status =
      p.state === "output-available"
        ? isError
          ? "error"
          : "done"
        : "running";

    // Real, human-readable detail pulled from the actual tool input.
    let detail: string | undefined;
    if (n === "web_search") detail = input.query;
    else if (n === "check_site_online") detail = input.url;
    else if (n === "generate_website") detail = input.prompt;
    else if (n === "query_project_data") detail = input.question ?? input.project_id;
    else if (n === "create_automation" || n === "run_automation")
      detail = input.name ?? input.automation_id;
    detail = detail ?? output.summary;

    // Real deployed code preview (first lines of the actual generated HTML).
    const code_preview =
      n === "generate_website" && typeof output.code === "string"
        ? firstLines(output.code)
        : undefined;

    steps.push({
      key: `${n}-${p.toolCallId ?? p.toolCallId ?? steps.length}`,
      kind: meta.kind,
      label: meta.label,
      icon: meta.icon,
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
        className="flex w-full items-center gap-2 px-3 py-2 text-left transition hover:bg-[#F3F3F1]"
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

      {feedOpen && (
        <ol className="space-y-0.5 border-t p-1.5" style={{ borderColor: "#E5E5E0" }}>
          {steps.map((s) => {
            const Icon = s.icon;
            const KindIcon = KIND_ICON[s.kind];
            const expandable = !!s.detail || !!s.code_preview;
            const isOpen = openRows[s.key] ?? s.status === "running";
            return (
              <li key={s.key} className="rounded-lg" style={{ background: "#FAFAF8" }}>
                <button
                  onClick={() =>
                    expandable &&
                    setOpenRows((prev) => ({ ...prev, [s.key]: !isOpen }))
                  }
                  className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left ${
                    expandable ? "hover:bg-[#F3F3F1]" : "cursor-default"
                  }`}
                >
                  {/* status */}
                  <span className="shrink-0">
                    {s.status === "running" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: "#6366F1" }} />
                    ) : s.status === "error" ? (
                      <X className="h-3.5 w-3.5" style={{ color: "#DC2626" }} />
                    ) : (
                      <Check className="h-3.5 w-3.5" style={{ color: "#16A34A" }} />
                    )}
                  </span>
                  {/* kind chip */}
                  <span
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                    style={{ background: "rgba(99,102,241,0.1)", color: "#6366F1" }}
                  >
                    <KindIcon className="h-3 w-3" /> {s.kind}
                  </span>
                  <span className="flex items-center gap-1.5 truncate" style={{ color: "#1A1A1A" }}>
                    <Icon className="h-3 w-3 shrink-0" style={{ color: "#6366F1" }} />
                    <span className="truncate">{s.label}</span>
                  </span>
                  {s.status === "running" && (
                    <span
                      className="ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold"
                      style={{ background: "rgba(217,119,6,0.12)", color: "#D97706" }}
                    >
                      Running
                    </span>
                  )}
                  {expandable && (
                    <span className={s.status === "running" ? "" : "ml-auto"}>
                      {isOpen ? (
                        <ChevronDown className="h-3 w-3" style={{ color: "#9A9A94" }} />
                      ) : (
                        <ChevronRight className="h-3 w-3" style={{ color: "#9A9A94" }} />
                      )}
                    </span>
                  )}
                </button>

                {isOpen && expandable && (
                  <div className="space-y-1.5 px-3 pb-2">
                    {s.detail && (
                      <div
                        className="rounded-md px-2 py-1 font-mono text-[11px]"
                        style={{ background: "#F3F3F1", color: "#6B6B6B" }}
                      >
                        {s.detail}
                      </div>
                    )}
                    {s.code_preview && (
                      <pre
                        className="overflow-x-auto rounded-md p-2 text-[10px] leading-relaxed text-white"
                        style={{ background: "rgba(26,26,26,0.92)" }}
                      >
                        <code>{s.code_preview}</code>
                      </pre>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
