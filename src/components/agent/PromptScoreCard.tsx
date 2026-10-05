import { useState } from "react";
import { motion } from "framer-motion";
import { Gauge } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * The prompt-quality gate.
 *
 * Every number and question here is the model's real `review_brief` output for
 * this exact brief — nothing is hardcoded. Under the 60% minimum the run stops
 * and the user answers 2-3 short questions, each pre-filled with the concrete
 * answer the agent suggests, so accepting the defaults is one click.
 */

export type PromptScore = {
  score: number;
  minimum: number;
  ready: boolean;
  questions: { question: string; suggestion: string }[];
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

export function promptScoreFromParts(parts: AnyPart[]): { key: string; score: PromptScore } | null {
  for (let i = (parts ?? []).length - 1; i >= 0; i--) {
    const p = parts[i];
    if (
      (p?.type === "tool-review_brief" || p?.type === "tool-score_prompt") &&
      p.state === "output-available" &&
      p.output
    ) {
      const out = p.output as Partial<PromptScore>;
      if (typeof out.score !== "number") return null;
      return {
        key: String(p.toolCallId ?? i),
        score: {
          score: out.score,
          minimum: out.minimum ?? 60,
          ready: !!out.ready,
          questions: Array.isArray(out.questions) ? out.questions.filter((q) => q?.question) : [],
        },
      };
    }
  }
  return null;
}

export function PromptScoreCard({
  score,
  disabled,
  onSubmit,
}: {
  score: PromptScore;
  disabled?: boolean;
  onSubmit: (answer: string) => void;
}) {
  const [answers, setAnswers] = useState<string[]>(() =>
    score.questions.map((q) => q.suggestion ?? ""),
  );
  const [sent, setSent] = useState(false);

  if (score.ready || score.questions.length === 0) {
    return (
      <motion.p
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-1.5 text-[13px] text-muted-foreground"
      >
        <Gauge className="h-3.5 w-3.5 text-emerald-500" />
        Prompt score is <span className="font-semibold text-foreground">{score.score}%</span> —
        ready to build.
      </motion.p>
    );
  }

  const canSend = !sent && !disabled && answers.some((a) => a.trim().length > 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="rounded-xl border border-border bg-card p-3.5"
    >
      <p className="text-[13px] font-semibold text-amber-600">
        Agent detected prompt score: {score.score}% (min {score.minimum}% required)
      </p>
      <p className="mt-1 text-[12px] text-muted-foreground">
        A few answers will make the result far closer to what you want.
      </p>

      <div className="mt-3 space-y-2.5">
        {score.questions.map((q, i) => (
          <div key={q.question} className="rounded-lg border border-border/70 bg-background p-2.5">
            <p className="text-[13px] font-medium text-foreground">{q.question}</p>
            <input
              value={answers[i] ?? ""}
              onChange={(e) =>
                setAnswers((prev) => prev.map((a, j) => (j === i ? e.target.value : a)))
              }
              disabled={sent || disabled}
              placeholder={q.suggestion}
              className="mt-1.5 w-full bg-transparent text-[13px] text-muted-foreground outline-none placeholder:text-muted-foreground/70 focus:text-foreground"
            />
          </div>
        ))}
      </div>

      <Button
        size="sm"
        className="mt-3"
        disabled={!canSend}
        onClick={() => {
          if (!canSend) return;
          setSent(true);
          const body = score.questions
            .map((q, i) => `${q.question}\n${(answers[i] ?? "").trim() || q.suggestion}`)
            .join("\n\n");
          onSubmit(body);
        }}
      >
        {sent ? "Answers sent" : "Continue"}
      </Button>
    </motion.div>
  );
}

export type EnhancedBrief = { score: number; enhanced: string; stack: string };

export function enhancedBriefFromParts(parts: AnyPart[]): EnhancedBrief | null {
  for (let i = (parts ?? []).length - 1; i >= 0; i--) {
    const p = parts[i];
    if (
      (p?.type === "tool-review_brief" || p?.type === "tool-enhance_prompt") &&
      p.state === "output-available" &&
      p.output?.enhanced
    ) {
      const out = p.output as EnhancedBrief;
      return { score: out.score, enhanced: out.enhanced, stack: out.stack };
    }
  }
  return null;
}

export function EnhancedBriefCard({ brief }: { brief: EnhancedBrief }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-1.5"
    >
      <p className="text-[13px] text-muted-foreground">
        Thanks — your final prompt score is{" "}
        <span className="font-semibold text-foreground">{brief.score}%</span>. I&apos;ve redrafted
        it as below and will build on that.
      </p>
      <p className="text-[13px] font-semibold text-foreground">Black Whole Enhanced</p>
      <p className="whitespace-pre-wrap text-[13px] leading-6 text-foreground/90">
        {brief.enhanced}
      </p>
      {brief.stack && (
        <p className="text-[13px] text-muted-foreground">Building with {brief.stack}.</p>
      )}
    </motion.div>
  );
}
