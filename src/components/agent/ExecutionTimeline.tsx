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
  MessageSquare,
} from "lucide-react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

const TOOL_META: Record<string, { label: string; icon: typeof Wrench }> = {
  web_search: { label: "Searching the web", icon: Search },
  check_site_online: { label: "Checking site status", icon: Globe },
  generate_website: { label: "Generating website", icon: Sparkles },
  query_project_data: { label: "Reading project data", icon: Globe },
  create_automation: { label: "Creating automation", icon: Wrench },
  run_automation: { label: "Running automation", icon: Wrench },
};

function toolName(type: string) {
  return type.startsWith("tool-") ? type.slice(5) : type;
}

type Step = {
  key: string;
  label: string;
  icon: typeof Wrench;
  state: "running" | "done" | "error";
  detail?: string;
};

/**
 * Live execution feed (Replit-Agent style). Reflects REAL backend SSE events:
 * the data-classify part, each tool part's state, and the streamed response.
 */
export function ExecutionTimeline({
  parts,
  streaming,
  hasText,
}: {
  parts: AnyPart[];
  streaming: boolean;
  hasText: boolean;
}) {
  const [open, setOpen] = useState(false);

  const classify = parts.find((p) => p.type === "data-classify");
  const toolParts = parts.filter(
    (p) => typeof p.type === "string" && p.type.startsWith("tool-"),
  );

  if (!classify && toolParts.length === 0) return null;

  const steps: Step[] = [];

  if (classify) {
    steps.push({
      key: "classify",
      label: "Classifying your request",
      icon: Brain,
      state: "done",
      detail: classify.data?.path,
    });
  }

  for (const p of toolParts) {
    const n = toolName(p.type);
    const meta = TOOL_META[n] ?? { label: n, icon: Wrench };
    const isError =
      p.state === "output-error" ||
      (p.output && (p.output.error || p.output.online === false));
    steps.push({
      key: `${n}-${p.toolCallId ?? Math.random()}`,
      label: `Calling ${n}`,
      icon: meta.icon,
      state:
        p.state === "output-available"
          ? isError
            ? "error"
            : "done"
          : "running",
      detail: p.output?.summary,
    });
  }

  const responseDone = hasText && !streaming;
  steps.push({
    key: "respond",
    label: "Preparing response",
    icon: MessageSquare,
    state: responseDone ? "done" : streaming ? "running" : "done",
  });

  const allDone = steps.every((s) => s.state !== "running");
  const errored = steps.some((s) => s.state === "error");

  // Collapsed one-line summary once complete.
  const summary = errored
    ? "Completed with an issue"
    : allDone
      ? `Done · ${steps.length} step${steps.length > 1 ? "s" : ""}`
      : steps.find((s) => s.state === "running")?.label + "…";

  return (
    <div
      className="mb-2 overflow-hidden rounded-xl border text-xs"
      style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}
    >
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left transition hover:bg-[#F3F3F1]"
      >
        {allDone ? (
          errored ? (
            <X className="h-3.5 w-3.5 shrink-0" style={{ color: "#DC2626" }} />
          ) : (
            <Check className="h-3.5 w-3.5 shrink-0" style={{ color: "#16A34A" }} />
          )
        ) : (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" style={{ color: "#6366F1" }} />
        )}
        <span className="flex-1 font-medium" style={{ color: "#1A1A1A" }}>
          {summary}
        </span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5" style={{ color: "#6B6B6B" }} />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" style={{ color: "#6B6B6B" }} />
        )}
      </button>

      {open && (
        <ol className="space-y-1 border-t px-3 py-2" style={{ borderColor: "#E5E5E0" }}>
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <li key={s.key} className="flex items-start gap-2">
                <span className="mt-0.5 shrink-0">
                  {s.state === "running" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: "#6366F1" }} />
                  ) : s.state === "error" ? (
                    <X className="h-3.5 w-3.5" style={{ color: "#DC2626" }} />
                  ) : (
                    <Check className="h-3.5 w-3.5" style={{ color: "#16A34A" }} />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5" style={{ color: "#1A1A1A" }}>
                    <Icon className="h-3 w-3" style={{ color: "#6366F1" }} />
                    {s.label}
                  </span>
                  {s.detail && (
                    <span className="block truncate" style={{ color: "#6B6B6B" }}>
                      {s.detail}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
