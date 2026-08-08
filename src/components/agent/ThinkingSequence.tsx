import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check } from "lucide-react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

/**
 * ThinkingSequence — the ONLY thinking indicator in the chat.
 *
 * Every frame is driven by the REAL SSE stream (message parts). Nothing here is
 * hardcoded, simulated with a fake delay, or a generic "researching…" label.
 *
 * STEP 1  Pure breathing glow near the avatar (no box, no text, no spinner).
 *         Shown the instant a message is sent, until the first real token or
 *         real tool part arrives.
 * STEP 2  Handled by the message bubble itself — real Gemini text streams in
 *         plainly (no box). This component renders nothing during Step 2.
 * STEP 3  A small box per REAL running tool. The live action text (real file /
 *         tool / query) is typed out character-by-character (~30ms). On finish
 *         a green check appears; when the run ends the boxes fade away.
 */

const GLOW = "#6366F1"; // brand indigo (spec allows warm gold #D4AF7A or indigo)

// Map each REAL backend tool to a live-status line built from its REAL input.
// If the input isn't there yet (input still streaming), we degrade to the verb.
function actionText(part: AnyPart): string {
  const type: string = part?.type ?? "";
  const name = type.replace(/^tool-/, "");
  const input = part?.input ?? part?.args ?? {};
  switch (name) {
    case "analyze_request":
      return "Analysing the brief — audience, tone and design direction";
    case "propose_plan":
      return input?.title ? `Planning: ${input.title}` : "Writing the build plan";
    case "web_search":
      return input?.query ? `Searching the web: ${input.query}` : "Searching the web";

    case "browse_website":
      return input?.url ? `Opening in browser: ${input.url}` : "Opening the website";
    case "check_site_online":
      return input?.url ? `Checking site: ${input.url}` : "Checking site status";
    case "generate_website":
    case "build_website":
      return input?.prompt
        ? `Writing files: ${String(input.prompt).slice(0, 80)}`
        : "Writing project files";
    case "read_file":
      return input?.path ? `Reading file: ${input.path}` : "Reading a file";
    case "list_files":
      return "Listing project files";
    case "query_project_data":
      return "Reading project data";
    case "create_automation":
      return input?.name ? `Creating automation: ${input.name}` : "Creating automation";
    case "run_automation":
      return "Running automation";

    default:
      return name.replace(/_/g, " ");
  }
}

type ActionState = {
  key: string;
  text: string;
  done: boolean;
  error: boolean;
  errorText?: string;
};

function operationText(operation: AnyPart): string {
  const verb = operation?.type === "read" ? "Reading file" : "Writing file";
  return `${verb}: ${operation?.path ?? "project file"}`;
}

function collectActions(parts: AnyPart[]): ActionState[] {
  const out: ActionState[] = [];
  parts.forEach((p, i) => {
    const type: string = p?.type ?? "";
    if (typeof type !== "string" || !type.startsWith("tool-")) return;
    const done = p.state === "output-available";
    const error = p.state === "output-error";
    // Prefer the real tool call id so the same box keeps typing as its input fills in.
    const key = p.toolCallId ?? p.id ?? `${type}-${i}`;
    out.push({
      key,
      text: actionText(p),
      done,
      error,
      errorText: error
        ? String(p?.errorText ?? p?.output?.error ?? "The operation failed.")
        : undefined,
    });

    // These steps are emitted only after the backend completed the corresponding
    // read/write. They are not a client-side list of intended files.
    const operations = p?.output?.operations;
    if (Array.isArray(operations)) {
      operations.forEach((operation: AnyPart, oi: number) => {
        if (!operation?.path) return;
        out.push({
          key: `${key}-operation-${oi}`,
          text: operationText(operation),
          done: true,
          error: false,
        });
      });
    }
  });
  return out;
}

/** Types `text` out character-by-character. Re-typing only the newly-added tail. */
function useTypewriter(text: string, speed = 30) {
  const [shown, setShown] = useState("");
  const idx = useRef(0);
  useEffect(() => {
    // If the target changed to a shorter/different string, restart the type-out.
    if (!text.startsWith(shown)) {
      idx.current = 0;
      setShown("");
    }
    const t = setInterval(() => {
      idx.current += 1;
      if (idx.current >= text.length) {
        setShown(text);
        clearInterval(t);
      } else {
        setShown(text.slice(0, idx.current));
      }
    }, speed);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, speed]);
  return shown;
}

function ActionBox({ action }: { action: ActionState }) {
  const typed = useTypewriter(action.text);
  const typing = typed.length < action.text.length && !action.done;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.2 }}
      className="inline-flex max-w-full items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs"
      style={{
        background: "#F3F3F1",
        borderColor: action.error ? "#DC2626" : "#E5E5E0",
        color: action.error ? "#DC2626" : "#1A1A1A",
      }}
    >
      <span className="truncate font-mono">
        {typed}
        {typing && (
          <span
            className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse align-middle"
            style={{ background: GLOW }}
          />
        )}
      </span>
      {action.done && (
        <motion.span
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 400, damping: 18 }}
          className="grid h-4 w-4 shrink-0 place-items-center rounded-full"
          style={{ background: "#16A34A" }}
        >
          <Check className="h-2.5 w-2.5 text-white" />
        </motion.span>
      )}
      {action.error && (
        <motion.span
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 400, damping: 18 }}
          className="grid h-4 w-4 shrink-0 place-items-center rounded-full"
          style={{ background: "#DC2626" }}
        >
          <span className="text-[10px] font-bold leading-none text-white">×</span>
        </motion.span>
      )}
      {action.errorText && (
        <span className="max-w-[min(70vw,520px)] truncate text-[10px]" title={action.errorText}>
          {action.errorText}
        </span>
      )}
    </motion.div>
  );
}

/** STEP 1 — the pure breathing glow. No box, no text, no spinner. */
function BreathingGlow() {
  return (
    <motion.span
      aria-label="Thinking"
      className="inline-block rounded-full"
      style={{ width: 22, height: 22, background: GLOW, filter: "blur(2px)" }}
      animate={{ opacity: [0.25, 0.6, 0.25], scale: [0.85, 1.12, 0.85] }}
      transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}

/**
 * Derives the human status verb for the current task from the REAL running
 * tools first, and otherwise from what the user actually asked for.
 */
export function taskStatusLabel(userText: string, parts: AnyPart[]): string {
  const running = parts.filter(
    (p) =>
      typeof p?.type === "string" &&
      p.type.startsWith("tool-") &&
      p.state !== "output-available" &&
      p.state !== "output-error",
  );
  const active = running[running.length - 1];
  if (active) {
    const name = String(active.type).replace(/^tool-/, "");
    if (name === "analyze_request") return "Analyzing";
    if (name === "propose_plan") return "Planning";
    if (name === "web_search") return "Researching";

    if (name === "check_site_online") return "Checking";
    if (name === "browse_website") return "Browsing";
    if (name === "generate_website" || name === "build_website") return "Building";
    if (name === "read_file" || name === "list_files") return "Reading";
    if (name === "query_project_data") return "Analyzing";
    if (name === "create_automation" || name === "run_automation") return "Working";
    return "Working";
  }

  const t = (userText || "").toLowerCase();
  if (!t) return "Thinking";
  if (/\b(search|research|find|look up|latest|news|competitor|who is|what is happening)\b/.test(t))
    return "Researching";
  if (/\b(build|create|make|design|website|site|landing page|app|page|clone|redesign)\b/.test(t))
    return "Building";
  if (/\b(fix|update|change|edit|improve|refactor|add|remove|deploy|run|automate)\b/.test(t))
    return "Working";
  if (/\b(analy[sz]e|report|summar|compare|review|check|audit|metrics|data)\b/.test(t))
    return "Analyzing";
  if (/\b(write|draft|copy|blog|email|caption|post)\b/.test(t)) return "Writing";
  return "Thinking";
}

function StatusLabel({ label }: { label: string }) {
  return (
    <span
      className="ml-2.5 bg-[linear-gradient(90deg,#8A8A8A_0%,#1A1A1A_45%,#8A8A8A_90%)] bg-[length:220%_100%] bg-clip-text text-sm font-medium text-transparent"
      style={{ animation: "warp-shimmer 1.8s linear infinite" }}
    >
      {label}…
    </span>
  );
}

export function ThinkingSequence({
  parts,
  streaming,
  hasText,
  taskLabel = "Thinking",
}: {
  parts: AnyPart[];
  streaming: boolean;
  hasText: boolean;
  taskLabel?: string;
}) {
  const actions = useMemo(() => collectActions(parts), [parts]);
  const classification = parts.find((part) => part?.type === "data-classify");
  const conversationOnly = classification?.data?.intent === "conversation";

  // STEP 1: message sent, no real token and no real tool yet → glow only.
  const showGlow = streaming && !conversationOnly && !hasText && actions.length === 0;

  // STEP 3: real tool boxes. Fade them all away once the run is over.
  const showBoxes = streaming && actions.length > 0;

  return (
    <>
      <AnimatePresence>
        {showGlow && (
          <motion.div
            key="glow"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="flex h-6 items-center"
          >
            <BreathingGlow />
            <StatusLabel label={taskLabel} />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showBoxes && (
          <motion.div
            key="boxes"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="mb-2 flex flex-col items-start gap-2"
          >
            <div className="flex items-center">
              <BreathingGlow />
              <StatusLabel label={taskLabel} />
            </div>
            {actions.map((a) => (
              <ActionBox key={a.key} action={a} />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
