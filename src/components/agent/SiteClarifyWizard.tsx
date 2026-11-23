import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { redraftBrief, type ClarifyOption } from "@/lib/site-clarify.functions";

/**
 * The rocket.new-style clarification gate for the site builder.
 *
 * Flow, exactly like Rocket:
 *   user prompt bubble → ONE clarifying question with selectable answers
 *   (title + description, radio style) + Other + black Submit, or the
 *   "I don't want to improve my prompt further" skip link →
 *   on answer: "Thank you for your responses." + the redrafted prompt
 *   block → the build starts with the redrafted brief.
 *
 * The chat shows the user's original prompt; the server receives the
 * redrafted brief (the same display-text pattern the game wizard uses).
 * There is NO prompt score anywhere — Nirpesh explicitly does not want it.
 */

export type ClarifyState = {
  prompt: string;
  reason: string;
  question: string;
  options: ClarifyOption[];
};

export function SiteClarifyWizard({
  state,
  onSkip,
  onResolved,
}: {
  state: ClarifyState;
  /** Skip: build with the original prompt as-is. */
  onSkip: () => void;
  /** Resolved: the redrafted brief is ready; BuildChat sends it. */
  onResolved: (enhanced: string, stack: string) => void;
}) {
  const [choice, setChoice] = useState<string>(state.options[0]?.title ?? "__other__");
  const [other, setOther] = useState("");
  const [phase, setPhase] = useState<"asking" | "redrafting" | "done">("asking");
  const redraftFn = useServerFn(redraftBrief);
  const [redraft, setRedraft] = useState<{ enhanced: string; stack: string } | null>(null);

  const answer = choice === "__other__" ? other.trim() : choice;
  const canSubmit = !!answer && phase === "asking";

  // After the answer, redraft the brief and hand it back to BuildChat.
  useEffect(() => {
    if (phase !== "redrafting") return;
    let cancelled = false;
    (async () => {
      try {
        const result = await redraftFn({
          data: { prompt: state.prompt, question: state.question, answer },
        });
        if (cancelled) return;
        setRedraft({ enhanced: result.enhanced, stack: result.stack });
        setPhase("done");
      } catch {
        if (cancelled) return;
        // Never stall: build with the original prompt + the answer folded in.
        setRedraft({
          enhanced: `${state.prompt}\n\nDirection from your answer: ${answer}. Build on that direction.`,
          stack: "HTML5, Tailwind CSS, Lucide Icons, JavaScript",
        });
        setPhase("done");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Once the redraft is shown, start the build with it (server gets the
  // enhanced brief; the chat bubble shows the original prompt).
  useEffect(() => {
    if (phase !== "done" || !redraft) return;
    const t = setTimeout(() => onResolved(redraft.enhanced, redraft.stack), 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, redraft]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-4"
    >
      {/* The user's prompt, as Rocket shows it */}
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-[13.5px] leading-6 text-primary-foreground">
          {state.prompt}
        </p>
      </div>

      <div className="flex gap-2.5">
        <div className="mt-0.5 h-6 w-6 shrink-0" />
        <div className="min-w-0 flex-1 space-y-3">
          {phase === "asking" && (
            <div className="space-y-1.5">
              {state.reason && (
                <p className="text-[12.5px] text-slate-600">{state.reason}</p>
              )}
              <p className="text-[13.5px] font-semibold text-[#0A0A0A]">{state.question}</p>

              <div className="space-y-1">
                {state.options.map((opt) => {
                  const selected = choice === opt.title;
                  return (
                    <button
                      key={opt.title}
                      type="button"
                      onClick={() => setChoice(opt.title)}
                      className="flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-1 py-1.5 text-left transition-colors hover:bg-black/[0.03]"
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          selected ? "border-[#0A0A0A] bg-background" : "border-black/30 bg-white"
                        }`}
                      >
                        {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13px] font-medium text-[#0A0A0A]">{opt.title}</span>
                        {opt.description && (
                          <span className="block text-[12px] leading-5 text-slate-600">
                            {opt.description}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setChoice("__other__")}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1.5 text-left transition-colors hover:bg-black/[0.03]"
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      choice === "__other__" ? "border-[#0A0A0A] bg-background" : "border-black/30 bg-white"
                    }`}
                  >
                    {choice === "__other__" && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                  <span className="text-[13px] font-medium text-[#0A0A0A]">Other</span>
                </button>
                {choice === "__other__" && (
                  <input
                    autoFocus
                    value={other}
                    onChange={(e) => setOther(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && canSubmit) {
                        e.preventDefault();
                        setPhase("redrafting");
                      }
                    }}
                    placeholder="Tell the agent what you want"
                    className="ml-9 w-[calc(100%-2.25rem)] rounded-lg border border-slate-200 bg-foreground px-2.5 py-1.5 text-[13px] text-[#0A0A0A] outline-none focus:border-slate-400"
                  />
                )}
              </div>

              <div className="flex items-center gap-4 pt-1">
                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={() => canSubmit && setPhase("redrafting")}
                  className="rounded-lg bg-background px-4 py-2 text-[12.5px] font-semibold text-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  Submit
                </button>
                <button
                  type="button"
                  onClick={onSkip}
                  className="text-[12px] text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline"
                >
                  I don&apos;t want to improve my prompt further
                </button>
              </div>
            </div>
          )}

          {phase === "redrafting" && (
            <p className="agent-live-glow text-[13px] text-slate-600">Redrafting your prompt…</p>
          )}

          {phase === "done" && redraft && (
            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 text-[13px] font-medium text-emerald-600">
                <Check className="h-3.5 w-3.5" />
                Thank you for your responses.
              </p>
              <p className="text-[13px] text-slate-600">
                I have redrafted your prompt as under and will proceed to execute on the same.
              </p>
              <p className="pt-1 text-[13px] font-semibold text-[#0A0A0A]">Black Whole Enhanced</p>
              <div className="rounded-xl border border-black/10 bg-foreground px-3.5 py-3">
                <p className="whitespace-pre-wrap text-[13px] leading-6 text-[#0A0A0A]">
                  {redraft.enhanced}
                </p>
                <p className="mt-2 text-[12.5px] text-slate-600">
                  Building with {redraft.stack}.
                </p>
              </div>
              <p className="agent-live-glow text-[12.5px] text-slate-600">Starting the build…</p>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
