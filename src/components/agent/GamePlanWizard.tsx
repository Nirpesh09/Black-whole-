/**
 * GamePlanWizard — Tesana-style conversational game planner.
 *
 * After the user describes a game, this full-screen wizard walks them
 * through 5 plan stages with themed quick-reply chips, a 3-step tracker
 * (Set your plan → Review your game plan → Start building), a live
 * question countdown, a generated game title, and a reviewable plan
 * before the real build starts in the workspace.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { createServerFn, useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowUp, Pencil, Plus, Sparkles } from "lucide-react";
import { ThinkingIndicator } from "@/components/agent/ThinkingIndicator";
import {
  createGamePlan,
  finalizeGamePlan,
  type GamePlan,
  type PlanQuestion,
} from "@/lib/games.functions";

export type PlanAnswers = {
  prompt: string;
  genre: string;
  art: string;
  world: string;
  progression: string;
  feel: string;
  mode: string;
};

/** What the wizard hands back when the user approves the plan. */
export type PlanResult = {
  answers: PlanAnswers;
  /** The games row created by createGamePlan, if the backend was reachable. */
  gameId?: string;
  /** The AI-composed plan from finalizeGamePlan (may be the fallback). */
  plan?: GamePlan;
};

const STAGES = ["Game idea", "Gameplay", "Direction", "World & Progression", "Look & Feel"];

const STOP = new Set([
  "a", "an", "the", "with", "and", "or", "of", "in", "on", "at", "to", "for", "while",
  "where", "who", "that", "this", "build", "make", "me", "game", "is", "are", "as",
  "by", "from", "up", "out", "your", "you", "it", "its", "into", "over", "then", "so",
]);

/** Derives a punchy game title from the prompt, e.g. "neon ... cores" → "Neon Core". */
export function deriveTitle(prompt: string): string {
  const words = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w));
  const pick = words.filter((w) => w.length > 2).slice(0, 2);
  const title = pick.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  return title || "Untitled Game";
}

type Question = {
  stage: string;
  /** Asked after we know the genre + prompt. */
  ask: (genre: string, prompt: string) => string;
  chips: (genre: string) => string[];
};

const QUESTIONS: Question[] = [
  {
    stage: "Look & Feel",
    ask: (_g, _p) =>
      "Great idea. First — how should it look: crisp 2D pixel art, smooth painted 2D with a soft glow, or 3D low-poly?",
    chips: () => ["2D pixel art", "2D painted, glowing", "3D low-poly neon", "You decide"],
  },
  {
    stage: "World & Progression",
    ask: (g, _p) => `Nice. Where does the ${g.toLowerCase()} live: a ruined neon megacity, floating sky islands, or somewhere else?`,
    chips: (g) =>
      ["Racing", "Sports"].includes(g)
        ? ["Neon night city streets", "Coastal highway at dusk", "Desert canyon rally", "You decide"]
        : ["Ruined neon megacity", "Floating sky islands", "Deep space station", "You decide"],
  },
  {
    stage: "Direction",
    ask: (_g, _p) =>
      "Love it. What does the player unlock as they progress: new areas, upgrades, or new abilities?",
    chips: () => ["Unlock new areas", "Upgrade your character", "New abilities & weapons", "You decide"],
  },
  {
    stage: "Gameplay",
    ask: (_g, _p) => "How should the whole thing feel — moody and atmospheric, or punchy arcade adrenaline?",
    chips: () => ["Moody and atmospheric", "Punchy arcade adrenaline", "Mix of both", "You decide"],
  },
  {
    stage: "Gameplay",
    ask: (_g, _p) => "Last one for now: purely solo, or solo with a leaderboard chasing your best run?",
    chips: () => ["Solo with a leaderboard", "Solo only, no scores", "Leaderboard plus daily runs", "You decide"],
  },
];

const FALLBACK_NOUN = "hero";

export function GamePlanWizard({
  prompt,
  genre,
  userName,
  onCancel,
  onFinish,
}: {
  prompt: string;
  genre: string;
  userName: string;
  onCancel: () => void;
  onFinish: (result: PlanResult) => void;
}) {
  const startPlan = useServerFn(createGamePlan);
  const finalize = useServerFn(finalizeGamePlan);
  const [gameId, setGameId] = useState<string | null>(null);
  const [aiQuestions, setAiQuestions] = useState<PlanQuestion[] | null>(null);
  const [plan, setPlan] = useState<GamePlan | null>(null);
  const [transcript, setTranscript] = useState<{ stage: string; answer: string }[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [custom, setCustom] = useState(false);
  const [customText, setCustomText] = useState("");
  const [answers, setAnswers] = useState<Partial<PlanAnswers>>({ prompt, genre });
  const [done, setDone] = useState(false);
  const [review, setReview] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);

  const title = useMemo(() => deriveTitle(prompt), [prompt]);
  const planTitleRef = useRef<string | null>(null);

  // Intro + Q&A transcript rendered as a chat log.
  const [log, setLog] = useState<{ role: "ai" | "user"; text: string }[]>([
    {
      role: "ai",
      text: `Hi ${userName} 👋 Welcome to the Black Whole Game Builder. Let's plan an amazing game together. Tell me about your idea and I'll turn it into a plan you can review — then we build the full game.`,
    },
    { role: "user", text: prompt },
  ]);

  useEffect(() => {
    // Persist the plan on the backend + try one cheap AI turn for real,
    // personalized questions. Template questions remain the fallback.
    startPlan({ data: { prompt, genre } })
      .then((r) => {
        setGameId(r.gameId);
        if (r.questions && r.questions.length >= 3) setAiQuestions(r.questions);
      })
      .catch(() => setGameId(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // Ask the first question after a short "thinking" beat, like the reference.
    setThinking(true);
    const t = setTimeout(() => {
      const q = QUESTIONS[0];
      setLog((l) => [...l, { role: "ai", text: q.ask(genre, prompt) }]);
      setThinking(false);
      setAnswers((a) => ({ ...a, art: a.art }));
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" });
  }, [log, thinking]);

  const answer = (choice: string) => {
    if (thinking) return;
    const q = QUESTIONS[qIndex];
    setLog((l) => [...l, { role: "user", text: choice }]);
    setCustom(false);
    setCustomText("");
    setAnswers((a) => {
      const next = { ...a } as Record<string, unknown>;
      if (qIndex === 0) next.art = choice;
      if (qIndex === 1) next.world = choice;
      if (qIndex === 2) next.progression = choice;
      if (qIndex === 3) next.feel = choice;
      if (qIndex === 4) next.mode = choice;
      return next as Partial<PlanAnswers>;
    });
    const nextIndex = qIndex + 1;
    setThinking(true);
    setTimeout(() => {
      setTranscript((t) => [
        ...t,
        { stage: q.stage, answer: choice },
      ]);
      if (nextIndex < QUESTIONS.length) {
        const ai = aiQuestions?.[nextIndex];
        const nq = QUESTIONS[nextIndex];
        setLog((l) => [
          ...l,
          { role: "ai", text: ai?.question || nq.ask(genre, prompt) },
        ]);
        setQIndex(nextIndex);
        setThinking(false);
      } else {
        const finishText = () => {
          setLog((l) => [
            ...l,
            {
              role: "ai",
              text: `Your game plan is ready, ${userName} — ${planTitleRef.current || title} is all set. Review it and start building.`,
            },
          ]);
          setThinking(false);
          setDone(true);
        };
        if (gameId) {
          finalize({
            data: { gameId, prompt, genre, answers: [...transcript, { stage: q.stage, answer: choice }] },
          })
            .then((r) => {
              setPlan(r.plan);
              planTitleRef.current = r.plan.title;
            })
            .catch(() => {})
            .finally(finishText);
        } else {
          finishText();
        }
      }
    }, 1100);
  };

  const submitCustom = () => {
    const t = customText.trim();
    if (!t) return;
    answer(t);
  };

  const chipList = QUESTIONS[Math.min(qIndex, QUESTIONS.length - 1)].chips(genre);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      {/* Starfield noise background */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {Array.from({ length: 64 }).map((_, i) => {
          const x = (i * 37.7) % 100;
          const y = (i * 53.3) % 100;
          const s = (i % 3) + 1;
          return (
            <span
              key={i}
              className="absolute rounded-full bg-white/60"
              style={{
                left: `${x}%`,
                top: `${y}%`,
                width: s,
                height: s,
                opacity: 0.15 + ((i * 7) % 50) / 100,
              }}
            />
          );
        })}
      </div>

      {/* 3-step tracker */}
      <header className="relative z-10 flex items-center gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
        <button
          onClick={onCancel}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-zinc-400 transition hover:text-white"
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <ol className="mx-auto flex items-center gap-2 text-[11px] font-medium sm:gap-4 sm:text-[12px]">
          {["Set your plan", "Review your game plan", "Start building your game"].map((s, i) => {
            const active = (done || review) && i === 1 ? true : i === 0 && !done;
            return (
              <li key={s} className="flex items-center gap-1.5 sm:gap-2">
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                    active ? "bg-white text-black" : "border border-white/25 text-zinc-500"
                  }`}
                >
                  {i + 1}
                </span>
                <span className={active ? "text-white" : "hidden text-zinc-500 sm:inline"}>{s}</span>
                {i < 2 && <span className="h-px w-3 bg-white/20 sm:w-6" />}
              </li>
            );
          })}
        </ol>
        <button
          onClick={() =>
            onFinish({
              answers: { prompt, genre, art: "", world: "", progression: "", feel: "", mode: "" },
            })
          }
          className="text-[12px] text-zinc-500 underline-offset-4 transition hover:text-white hover:underline"
        >
          Skip
        </button>
      </header>

      {/* Chat area */}
      <div ref={chatRef} className="relative z-10 mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-4 py-6">
        <div className="space-y-4">
          {log.map((m, i) =>
            m.role === "ai" ? (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="max-w-[85%] rounded-2xl rounded-tl-sm bg-[#1c1c1c] px-4 py-3 text-[13.5px] leading-relaxed text-zinc-200"
              >
                {m.text}
              </motion.div>
            ) : (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-sm bg-white px-4 py-2.5 text-[13.5px] font-medium text-black"
              >
                {m.text}
              </motion.div>
            ),
          )}
          {thinking && (
            <div className="px-1">
              <ThinkingIndicator />
            </div>
          )}
        </div>

        {/* Ready modal */}
        <AnimatePresence>
          {done && !review && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="mt-8 flex flex-col items-center rounded-3xl border border-white/10 bg-white/[0.03] px-6 py-10 text-center backdrop-blur"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-zinc-400">
                Your game plan is ready
              </p>
              <h2 className="mt-3 text-3xl font-bold">{plan?.title || title}</h2>
              <button
                onClick={() => setReview(true)}
                className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-zinc-200"
              >
                View your game plan <ArrowUp className="h-4 w-4 rotate-45" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Quick-reply chips / custom input */}
      {!done && (
        <div className="relative z-10 mx-auto w-full max-w-2xl px-4 pb-4">
          <AnimatePresence mode="popLayout">
            {!custom ? (
              <motion.div
                key="chips"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="flex flex-wrap gap-2"
              >
                {chipList.map((c) => (
                  <button
                    key={c}
                    onClick={() => answer(c)}
                    disabled={thinking}
                    className="rounded-full bg-[#202020] px-4 py-2 text-[13px] font-medium text-zinc-200 transition hover:bg-[#2a2a2a] disabled:opacity-50"
                  >
                    {c === "You decide" ? "✨ " : ""}
                    {c}
                  </button>
                ))}
                <button
                  onClick={() => setCustom(true)}
                  disabled={thinking}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-[13px] font-medium text-zinc-300 transition hover:text-white disabled:opacity-50"
                >
                  <Pencil className="h-3 w-3" /> Write my own
                </button>
              </motion.div>
            ) : (
              <motion.div
                key="custom"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl bg-[#202020] p-3"
              >
                <textarea
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      submitCustom();
                    }
                  }}
                  rows={2}
                  autoFocus
                  placeholder="Or type your own answer…"
                  className="w-full resize-none rounded-xl bg-transparent px-3 py-2 text-[13.5px] text-white placeholder-zinc-500 outline-none"
                />
                <div className="mt-1 flex items-center">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-zinc-400">
                    <Plus className="h-4 w-4" />
                  </span>
                  <button
                    onClick={() => setCustom(false)}
                    className="ml-2 text-[12px] text-zinc-500 underline"
                  >
                    Use suggestions
                  </button>
                  <button
                    onClick={submitCustom}
                    disabled={!customText.trim() || thinking}
                    className="ml-auto flex h-8 w-8 items-center justify-center rounded-full bg-white text-black transition disabled:opacity-40"
                    aria-label="Send answer"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Stage progress tracker */}
          <div className="mt-4 rounded-2xl bg-[#161616] px-4 py-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                Game plan progress
              </p>
              <p className="text-[11px] font-semibold tabular-nums text-white">
                {Math.min(qIndex + 1, 5)}/5
              </p>
            </div>
            <div className="mt-2.5 flex items-center gap-1">
              {STAGES.map((s, i) => (
                <div key={s} className="flex flex-1 flex-col items-center gap-1">
                  <span
                    className={`h-1.5 w-full rounded-full transition-all duration-500 ${
                      i <= qIndex ? "bg-white" : "bg-white/15"
                    }`}
                  />
                  <span
                    className={`text-[9.5px] leading-tight ${
                      i <= qIndex ? "text-zinc-300" : "text-zinc-600"
                    }`}
                  >
                    {s}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Review screen (step 2) */}
      <AnimatePresence>
        {review && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-20 overflow-y-auto bg-[#0c0c0c] px-4 py-10"
          >
            <div className="mx-auto max-w-2xl">
              <p className="text-center text-[11px] font-semibold uppercase tracking-[0.3em] text-zinc-500">
                Your game plan
              </p>
              <h2 className="mt-3 text-center text-3xl font-bold">{title}</h2>
              <p className="mt-2 text-center text-[13px] text-zinc-500">
                {genre} · {plan?.concept ? "plan by Black Whole AI" : "your choices"}
              </p>
              {plan?.concept && (
                <p className="mx-auto mt-4 max-w-xl text-center text-[14px] leading-relaxed text-zinc-300">
                  {plan.concept}
                </p>
              )}
              {plan?.mechanics?.length ? (
                <div className="mt-4 rounded-2xl border border-white/[0.08] bg-[#161616] p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-violet-300">
                    Core mechanics
                  </p>
                  <ul className="mt-2 space-y-1 text-[13px] text-zinc-300">
                    {plan.mechanics.map((m) => (
                      <li key={m}>• {m}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {[
                  { label: "Your idea", value: prompt },
                  { label: "Look & feel", value: plan?.artDirection || answers.art || "AI's choice" },
                  { label: "World", value: plan?.features?.[0] || answers.world || "AI's choice" },
                  { label: "Progression", value: answers.progression || "AI's choice" },
                  { label: "Vibe", value: answers.feel || "AI's choice" },
                  { label: "Mode", value: answers.mode || "AI's choice" },
                ].map((r) => (
                  <div key={r.label} className="rounded-2xl border border-white/[0.08] bg-[#161616] p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-violet-300">
                      {r.label}
                    </p>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-200">{r.value}</p>
                  </div>
                ))}
              </div>
              <div className="mt-8 flex flex-col items-center gap-3">
                <button
                  onClick={() =>
                    onFinish({ answers: answers as PlanAnswers, gameId: gameId ?? undefined, plan: plan ?? undefined })
                  }
                  className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-black transition hover:bg-zinc-200"
                >
                  <Sparkles className="h-4 w-4" /> Start building {plan?.title || title}
                </button>
                <button
                  onClick={onCancel}
                  className="text-[12px] text-zinc-500 underline underline-offset-4 hover:text-zinc-300"
                >
                  Cancel and go back
                </button>
              </div>
              <p className="mt-6 text-center text-[11.5px] text-zinc-600">
                The agent builds your game live in the workspace next — keep chatting to refine it.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
