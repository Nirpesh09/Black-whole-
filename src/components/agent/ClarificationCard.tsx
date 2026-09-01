import { useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";

/**
 * PHASE 2 — the real clarifying question.
 *
 * Rendered only when the model actually called `ask_clarification`, and every
 * word here (reason, question, options) is the model's real output for this
 * request — nothing is hardcoded. The run stops until the user submits a real
 * answer, which is sent back as the next message.
 */

export type Clarification = {
  reason: string;
  question: string;
  options: string[];
};

export function clarificationFromParts(parts: unknown[]): {
  key: string;
  clarification: Clarification;
} | null {
  for (let i = (parts ?? []).length - 1; i >= 0; i--) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p = parts[i] as any;
    if (p?.type === "tool-ask_clarification" && p.state === "output-available" && p.output) {
      const out = p.output as Partial<Clarification>;
      if (!out.question) return null;
      return {
        key: String(p.toolCallId ?? i),
        clarification: {
          reason: out.reason ?? "",
          question: out.question,
          options: Array.isArray(out.options) ? out.options.filter(Boolean) : [],
        },
      };
    }
  }
  return null;
}

export function ClarificationCard({
  clarification,
  disabled,
  onSubmit,
}: {
  clarification: Clarification;
  disabled?: boolean;
  onSubmit: (answer: string) => void;
}) {
  const [choice, setChoice] = useState<string>(clarification.options[0] ?? "other");
  const [other, setOther] = useState("");
  const [sent, setSent] = useState(false);

  const answer = choice === "other" ? other.trim() : choice;
  const canSend = !!answer && !sent && !disabled;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="rounded-xl border border-border bg-card p-3.5"
    >
      {clarification.reason && (
        <p className="text-sm text-muted-foreground">{clarification.reason}</p>
      )}
      <p className="mt-2 text-sm font-medium text-foreground">{clarification.question}</p>

      <div className="mt-3 space-y-1.5">
        {clarification.options.map((opt) => (
          <label
            key={opt}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-secondary/60"
          >
            <input
              type="radio"
              name={`clarify-${clarification.question}`}
              checked={choice === opt}
              onChange={() => setChoice(opt)}
              disabled={sent || disabled}
              className="h-3.5 w-3.5 accent-[hsl(var(--primary))]"
            />
            <span>{opt}</span>
          </label>
        ))}
        <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-secondary/60">
          <input
            type="radio"
            name={`clarify-${clarification.question}`}
            checked={choice === "other"}
            onChange={() => setChoice("other")}
            disabled={sent || disabled}
            className="h-3.5 w-3.5 accent-[hsl(var(--primary))]"
          />
          <span>Other</span>
        </label>
        {choice === "other" && (
          <input
            value={other}
            onChange={(e) => setOther(e.target.value)}
            disabled={sent || disabled}
            placeholder="Tell the agent what you want"
            className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary"
          />
        )}
      </div>

      <Button
        size="sm"
        className="mt-3"
        disabled={!canSend}
        onClick={() => {
          if (!canSend) return;
          setSent(true);
          onSubmit(answer);
        }}
      >
        {sent ? "Answer sent" : "Submit"}
      </Button>
    </motion.div>
  );
}
