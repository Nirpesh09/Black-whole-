import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import type { UIMessage } from "ai";
import type { AgentTask } from "@/components/workspace/AgentUx";

// ---------------------------------------------------------------------------
// Follow-up suggestions — the Base44 pattern observed in their builder:
// after a run settles, the agent offers contextual next moves as chips
// ("Add task due dates", "Organize with categories", …) plus a ghost
// inline suggestion in the composer ("Press Tab to accept").
//
// These are NOT fake UI: every chip is a real prompt handed to the same
// send pipeline as typed messages, and the bank is chosen from the actual
// run context — the agent's last message and its real task list.
// ---------------------------------------------------------------------------

export function buildFollowUps(opts: {
  lastAssistantText: string;
  tasks: AgentTask[];
  projectFresh: boolean;
  /** Real work the agent did this run, so suggestions track actual state. */
  filesWritten?: number;
  hadError?: boolean;
}): string[] {
  const text = (opts.lastAssistantText || "").toLowerCase();
  const items: string[] = [];

  // 1) What is NOT done yet wins over generic polish: the open tasks are the
  //    honest to-do list, so offer them back as one-tap prompts.
  const open = (opts.tasks ?? []).filter((t) => t.status === "pending" || t.status === "running");
  for (const t of open.slice(0, 2)) {
    if (t.title) items.push(`Finish: ${t.title}`);
  }

  // 2) A run that ended in an error gets recovery moves, not growth moves.
  if (opts.hadError) {
    items.push("Continue from where it stopped", "Retry the last step with a different approach");
  }

  // 3) Suggestions follow the real build state: nothing written yet means the
  //    first move is the scaffold, not colour polish.
  if (!opts.projectFresh && (opts.filesWritten ?? 0) === 0) {
    items.push("Write the first screen now", "Start with the page structure and layout");
  }

  const has = (...words: string[]) => words.some((w) => text.includes(w));

  // Contextual chips derived from what the agent actually just did/said.
  if (has("form", "contact", "signup", "login")) {
    items.push("Add validation and success states to the form");
  }
  if (has("dashboard", "chart", "analytics", "table")) {
    items.push("Add filters to the data table");
  }
  if (has("store", "product", "shop", "cart", "pricing")) {
    items.push("Add a product/pricing section with cards");
  }
  if (has("image", "photo", "gallery")) {
    items.push("Add an image gallery with hover effects");
  }
  if (has("blog", "article", "post")) {
    items.push("Add a blog section with cards");
  }
  if (has("mobile", "responsive")) {
    items.push("Make every section fully responsive");
  }
  if (has("publish", "deploy", "live")) {
    items.push("Publish this site to a live URL");
  }

  // Base44 always offers polish + growth moves after a real build.
  if (!opts.projectFresh) {
    items.push(
      "Polish the colors, spacing and typography",
      "Add SEO meta tags and a favicon",
      "Add smooth scroll animations between sections",
    );
  } else {
    items.push(
      "Make it fully responsive on mobile",
      "Add a contact form with validation",
      "Add SEO meta tags and a favicon",
    );
  }

  // De-duplicate, keep order, cap at 4 chips like Base44's card row.
  return [...new Set(items)].slice(0, 4);
}

export function lastAssistantText(messages: UIMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.role !== "assistant") continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const parts = (m.parts ?? []) as any[];
    return parts
      .filter((p) => p.type === "text")
      .map((p) => p.text)
      .join(" ")
      .trim();
  }
  return "";
}

export function useFollowUps(opts: {
  messages: UIMessage[];
  tasks: AgentTask[];
  busy: boolean;
  projectFresh: boolean;
  filesWritten?: number;
  hadError?: boolean;
}): string[] {
  const text = useMemo(() => lastAssistantText(opts.messages), [opts.messages]);
  return useMemo(
    () =>
      opts.busy
        ? []
        : buildFollowUps({
            lastAssistantText: text,
            tasks: opts.tasks,
            projectFresh: opts.projectFresh,
            filesWritten: opts.filesWritten,
            hadError: opts.hadError,
          }),
    [text, opts.tasks, opts.busy, opts.projectFresh, opts.filesWritten, opts.hadError],
  );
}

export function FollowUpChips({
  items,
  onPick,
  inline = false,
}: {
  items: string[];
  onPick: (text: string) => void;
  /** Single-row variant for the composer's status rail (never wraps). */
  inline?: boolean;
}) {
  if (!items.length) return null;
  return (
    <div
      className={
        inline
          ? "flex flex-nowrap items-center gap-1.5"
          : "mb-2 flex flex-wrap items-center gap-1.5"
      }
      aria-label="Suggested next steps"
    >
      <span className="mr-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
        <Sparkles className="h-3 w-3" />
        Suggestions
      </span>
      {items.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onPick(item)}
          className="rounded-full border border-border/70 bg-muted/40 px-3 py-1 text-[12px] text-foreground/85 transition hover:border-primary/40 hover:bg-primary/10 hover:text-foreground"
        >
          {item}
        </button>
      ))}
    </div>
  );
}

/**
 * GhostSuggestion — Base44's "Press Tab to accept" inline ghost shown inside
 * the composer when it is empty and idle. Tab accepts the suggestion; any
 * other key dismisses it for this idle period.
 */
export function GhostSuggestion({
  text,
  active,
  input,
  onAccept,
}: {
  text: string;
  active: boolean;
  input: string;
  onAccept: () => void;
}) {
  const [dismissed, setDismissed] = useState(false);
  const prevInput = useRef(input);

  // Typing or a new run resets the dismissal so the ghost can come back
  // naturally on the next idle moment.
  useEffect(() => {
    if (prevInput.current !== input) {
      setDismissed(false);
      prevInput.current = input;
    }
    if (input) setDismissed(false);
  }, [input]);

  // Listen for Tab at the textarea level is handled by the parent; here we
  // only render. Parent calls onAccept when Tab is pressed with ghost shown.
  const visible = active && !dismissed && !input.trim() && text;
  if (!visible) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="pointer-events-none absolute inset-x-3 top-0 select-none pt-[calc((72px-40px)/2)] text-sm leading-6"
        aria-hidden="true"
      >
        <span className="text-muted-foreground/45">
          Suggestion:{" "}
          <span className="text-muted-foreground/70">{text}</span>{" "}
          <span className="text-muted-foreground/45">Press Tab to accept.</span>
        </span>
      </motion.div>
    </AnimatePresence>
  );
}
