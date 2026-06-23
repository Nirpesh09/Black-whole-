import { useState } from "react";
import { motion } from "framer-motion";
import { Wand2, Send, Check } from "lucide-react";
import type { ClarifyQuestion } from "@/lib/cosmic-agent.server";

export function ClarifyCard({
  questions,
  onSubmit,
  disabled,
}: {
  questions: ClarifyQuestion[];
  onSubmit: (answers: { question: string; answer: string }[]) => void;
  disabled?: boolean;
}) {
  // selected option index per question; default to suggested
  const [selected, setSelected] = useState<number[]>(
    questions.map((q) => q.suggested ?? 0),
  );
  const [sent, setSent] = useState(false);

  function pick(qi: number, oi: number) {
    setSelected((prev) => prev.map((v, i) => (i === qi ? oi : v)));
  }

  function build() {
    return questions.map((q, i) => ({
      question: q.question,
      answer: q.options[selected[i]] ?? q.options[0],
    }));
  }

  function autoFill() {
    setSelected(questions.map((q) => q.suggested ?? 0));
  }

  function send() {
    if (sent) return;
    setSent(true);
    onSubmit(build());
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-primary/30 bg-card/60 p-4"
    >
      <p className="mb-3 text-sm text-muted-foreground">
        A few quick questions to make this beautiful:
      </p>
      <div className="space-y-4">
        {questions.map((q, qi) => (
          <div key={qi}>
            <p className="mb-2 text-sm font-medium">{q.question}</p>
            <div className="flex flex-wrap gap-2">
              {q.options.map((opt, oi) => {
                const active = selected[qi] === oi;
                return (
                  <button
                    key={oi}
                    disabled={sent || disabled}
                    onClick={() => pick(qi, oi)}
                    className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
                      active
                        ? "border-primary bg-primary/15 text-foreground"
                        : "border-border/60 bg-card/40 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {active && <Check className="mr-1 inline h-3 w-3 text-primary" />}
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-2">
        <button
          disabled={sent || disabled}
          onClick={() => {
            autoFill();
            // auto-answer also sends for a one-tap flow
            setSent(true);
            onSubmit(
              questions.map((q) => ({
                question: q.question,
                answer: q.options[q.suggested ?? 0] ?? q.options[0],
              })),
            );
          }}
          className="flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm font-medium text-accent transition-colors hover:bg-accent/20 disabled:opacity-50"
        >
          <Wand2 className="h-4 w-4" /> Auto-answer
        </button>
        <button
          disabled={sent || disabled}
          onClick={send}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-gradient-cosmic px-3 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Send className="h-4 w-4" /> {sent ? "Building…" : "Send & Build"}
        </button>
      </div>
    </motion.div>
  );
}
