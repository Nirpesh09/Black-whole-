import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUp,
  Brain,
  Camera,
  Coffee,
  Globe,
  Hammer,
  Link2,
  ListChecks,
  Mic,
  MicOff,
  Shuffle,
  Sparkles,
  Store,
  Users,
} from "lucide-react";
import { useBuildPreferences, type ReasoningLevel } from "@/hooks/use-build-preferences";
import { cn } from "@/lib/utils";
import { EASE } from "./motion";
import { BorderBeam } from "@/components/animations";
import { AgentOrb } from "@/components/ui/ThinkingOrb";

/** Briefs that show what a useful prompt actually looks like. */
const BRIEF_POOL: { icon: typeof Coffee; text: string }[] = [
  {
    icon: Hammer,
    text: "A one-page site for a ceramics studio in Pune — work, weekend classes, email to book",
  },
  {
    icon: Store,
    text: "Landing page for a family roofing firm: quotes, three customer reviews, areas covered",
  },
  {
    icon: Camera,
    text: "Portfolio for a documentary photographer, full-bleed images and a contact form",
  },
  {
    icon: Coffee,
    text: "Menu and booking page for a neighbourhood café, with opening hours and a map",
  },
  {
    icon: Users,
    text: "Site for a yoga teacher in Lisbon: class timetable, pricing, WhatsApp to reserve",
  },
  {
    icon: Globe,
    text: "Bilingual landing page for a Berlin tax advisor — services, fees, booking calendar",
  },
  {
    icon: Sparkles,
    text: "Waitlist page for an indie note-taking app, with three screenshots and an email form",
  },
  {
    icon: Store,
    text: "Online catalogue for a vintage furniture shop: filterable gallery, enquiry button",
  },
];

const WORD_LIMIT_HINT = 1200;

/** Deterministic, local check of what a brief covers. No model call, no theatre. */
function analyseBrief(text: string) {
  const t = text.trim();
  const lower = t.toLowerCase();
  const words = t ? t.split(/\s+/).length : 0;
  const urls = (t.match(/https?:\/\/[^\s)]+/g) ?? []).length;
  const subject = words >= 5;
  const audience =
    /\b(for|aimed at|targeting)\b/.test(lower) ||
    /\b(customers?|clients?|visitors?|students?|families|parents|founders|teams?|patients?|members?|guests?)\b/.test(
      lower,
    ) ||
    /\bin [a-z]{3,}/.test(lower);
  const content =
    /\b(pages?|sections?|menu|about|services?|pricing|prices?|reviews?|testimonials?|gallery|blog|faq|hours|map|timetable|schedule|catalogue|catalog|portfolio|screenshots?|classes?|team)\b/.test(
      lower,
    ) || (t.match(/,/g) ?? []).length >= 2;
  const action =
    /\b(book|booking|email|call|contact|buy|purchase|sign ?up|subscribe|download|quote|quotes|order|whatsapp|form|reserve|enquir|inquir|waitlist|apply|donate)\w*/.test(
      lower,
    );
  const checks = [
    { key: "subject", ok: subject, tip: "Say what the site is for in one sentence" },
    { key: "audience", ok: audience, tip: "Add who it is for, or where the business is" },
    { key: "content", ok: content, tip: "List the pages or sections you want" },
    { key: "action", ok: action, tip: "Say what visitors should do — book, email, buy" },
  ] as const;
  const score = checks.filter((c) => c.ok).length;
  const next =
    checks.find((c) => !c.ok)?.tip ?? "Good to go — the agent may still ask two short questions";
  const label = [
    "Add a few details",
    "Getting there",
    "Solid brief",
    "Strong brief",
    "Excellent brief",
  ][score]!;
  return { words, urls, score, label, next, checks };
}

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
      }) => void)
    | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

function getSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const REASONING: { id: ReasoningLevel; label: string; hint: string }[] = [
  { id: "standard", label: "Standard", hint: "Fast, good for most sites" },
  { id: "deep", label: "Deep", hint: "Thinks longer about structure" },
  { id: "expert", label: "Expert", hint: "Slowest, most careful" },
];

export function HeroComposer({
  authed,
  starting,
  onSubmit,
  value,
  onChange,
}: {
  authed: boolean;
  starting: boolean;
  onSubmit: (text: string) => void;
  value: string;
  onChange: (text: string) => void;
}) {
  const reduce = useReducedMotion();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { mode, setMode, reasoning, setReasoning } = useBuildPreferences();
  const [focused, setFocused] = useState(false);
  const [page, setPage] = useState(0);
  const [placeholder, setPlaceholder] = useState(BRIEF_POOL[0]!.text);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const baseRef = useRef("");

  const analysis = useMemo(() => analyseBrief(value), [value]);
  const empty = !value.trim();

  // Suggestions shown four at a time; shuffle rotates through the pool.
  const suggestions = useMemo(() => {
    const out = [];
    for (let i = 0; i < 4; i++) out.push(BRIEF_POOL[(page * 4 + i) % BRIEF_POOL.length]!);
    return out;
  }, [page]);

  // Typewriter placeholder, only while the box is empty. Runs in an effect so
  // the server HTML carries the first full brief and hydration is untouched.
  useEffect(() => {
    if (!empty || reduce) return;
    let index = 1;
    let pos = BRIEF_POOL[0]!.text.length;
    let phase: "hold" | "erase" | "type" = "hold";
    let timer = 0;
    const tick = () => {
      const current = BRIEF_POOL[index % BRIEF_POOL.length]!.text;
      const prev = BRIEF_POOL[(index - 1 + BRIEF_POOL.length) % BRIEF_POOL.length]!.text;
      let delay = 24;
      if (phase === "hold") {
        phase = "erase";
        delay = 2600;
      } else if (phase === "erase") {
        pos = Math.max(0, pos - 3);
        setPlaceholder(prev.slice(0, pos) + (pos > 0 ? "▍" : ""));
        delay = 12;
        if (pos === 0) phase = "type";
      } else {
        pos = Math.min(current.length, pos + 1);
        setPlaceholder(current.slice(0, pos) + (pos < current.length ? "▍" : ""));
        delay = 18 + Math.random() * 30;
        if (pos === current.length) {
          phase = "hold";
          index++;
        }
      }
      timer = window.setTimeout(tick, delay);
    };
    timer = window.setTimeout(tick, 1800);
    return () => window.clearTimeout(timer);
  }, [empty, reduce]);

  // Auto-grow between 3 and ~10 lines.
  const grow = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 112), 320)}px`;
  }, []);
  useEffect(grow, [value, grow]);

  useEffect(() => {
    setSpeechSupported(!!getSpeechRecognition());
    return () => recRef.current?.stop();
  }, []);

  function toggleVoice() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const Ctor = getSpeechRecognition();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = navigator.language || "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    baseRef.current = value ? `${value.trimEnd()} ` : "";
    rec.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) transcript += event.results[i]![0]!.transcript;
      onChange(baseRef.current + transcript);
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
    };
    rec.onerror = () => {
      setListening(false);
      recRef.current = null;
    };
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  function pick(text: string) {
    onChange(text);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      el?.focus();
      el?.setSelectionRange(text.length, text.length);
    });
  }

  const canSubmit = !empty && !starting;

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* ── The bar ─────────────────────────────────────────── */}
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.8, delay: 0.55, ease: EASE }}
        className={cn("home-beam relative rounded-[22px] p-px", focused && "home-beam--active")}
        data-listening={listening || undefined}
      >
        <form
          id="brief"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSubmit) onSubmit(value);
          }}
          className="home-composer relative overflow-hidden rounded-[21px]"
        >
          <BorderBeam duration={7} size={90} colorFrom="#3b82f6" colorTo="#8b5cf6" />
          <label htmlFor="home-prompt" className="sr-only">
            Describe the website you want
          </label>
          <textarea
            ref={textareaRef}
            id="home-prompt"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && canSubmit) {
                event.preventDefault();
                onSubmit(value);
              }
            }}
            rows={3}
            spellCheck
            placeholder={placeholder}
            className="block min-h-28 w-full resize-none bg-transparent px-5 pb-2 pt-5 text-[15px] leading-7 text-foreground outline-none placeholder:text-muted-foreground/60 sm:text-[17px]"
          />

          {/* Live read of the brief — tiny, honest, local. */}
          <div className="flex items-center gap-3 px-5 pb-3">
            <div className="flex items-center gap-1" aria-hidden="true">
              {analysis.checks.map((c, i) => (
                <motion.span
                  key={c.key}
                  animate={{
                    backgroundColor: c.ok
                      ? "var(--primary)"
                      : "color-mix(in oklab, var(--foreground) 14%, transparent)",
                    scaleY: c.ok ? 1 : 0.6,
                  }}
                  transition={{ duration: 0.35, delay: i * 0.04 }}
                  className="h-1.5 w-6 rounded-full"
                />
              ))}
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={empty ? "empty" : analysis.next}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.25 }}
                className="min-w-0 truncate text-xs text-muted-foreground"
                aria-live="polite"
              >
                {empty ? (
                  "Tip: say what it is, who it is for, which pages, and what visitors should do."
                ) : (
                  <>
                    <span className="font-semibold text-foreground/80">{analysis.label}.</span>{" "}
                    {analysis.next}
                  </>
                )}
              </motion.p>
            </AnimatePresence>
            {analysis.urls > 0 && (
              <motion.span
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary"
              >
                <Link2 className="h-3 w-3" /> will open {analysis.urls} link
                {analysis.urls > 1 ? "s" : ""}
              </motion.span>
            )}
          </div>

          {/* ── Toolbar ── */}
          <div className="flex flex-wrap items-center gap-2 border-t border-border/60 bg-background/30 p-2">
            {/* Build / Plan */}
            <div
              role="radiogroup"
              aria-label="Start mode"
              className="relative flex rounded-xl border border-border/70 bg-background/60 p-0.5"
            >
              {(["build", "plan"] as const).map((item) => {
                const active = mode === item;
                return (
                  <button
                    key={item}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMode(item)}
                    title={
                      item === "build" ? "Start building straight away" : "Approve an outline first"
                    }
                    className={cn(
                      "relative z-10 flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-xs font-semibold capitalize transition-colors",
                      active
                        ? "text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="home-mode-pill"
                        className="absolute inset-0 -z-10 rounded-[10px] bg-primary shadow-[0_0_18px_color-mix(in_oklab,var(--primary)_45%,transparent)]"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      />
                    )}
                    {item === "build" ? (
                      <Hammer className="h-3.5 w-3.5" />
                    ) : (
                      <ListChecks className="h-3.5 w-3.5" />
                    )}
                    {item}
                  </button>
                );
              })}
            </div>

            {/* Reasoning */}
            <label className="relative flex h-9 items-center gap-1.5 rounded-xl border border-border/70 bg-background/60 pl-2.5 pr-1 text-xs font-semibold text-foreground">
              <Brain className="h-3.5 w-3.5 text-primary" />
              <span className="sr-only">Reasoning level</span>
              <select
                value={reasoning}
                onChange={(event) => setReasoning(event.target.value as ReasoningLevel)}
                className="h-full cursor-pointer appearance-none bg-transparent pr-5 text-xs font-semibold outline-none"
                title={REASONING.find((r) => r.id === reasoning)?.hint}
              >
                {REASONING.map((r) => (
                  <option key={r.id} value={r.id} className="bg-popover text-popover-foreground">
                    {r.label}
                  </option>
                ))}
              </select>
              <svg
                aria-hidden="true"
                viewBox="0 0 10 6"
                className="pointer-events-none absolute right-2 h-1.5 w-2.5 fill-none stroke-current stroke-[1.6]"
              >
                <path d="M1 1l4 4 4-4" />
              </svg>
            </label>

            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoice}
                aria-pressed={listening}
                aria-label={listening ? "Stop dictating" : "Dictate your brief"}
                title={listening ? "Stop dictating" : "Dictate your brief"}
                className={cn(
                  "relative flex h-9 w-9 items-center justify-center rounded-xl border transition-colors",
                  listening
                    ? "border-destructive/50 bg-destructive/15 text-destructive"
                    : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground",
                )}
              >
                {listening && (
                  <span
                    className="absolute inset-0 animate-ping rounded-xl border border-destructive/50"
                    aria-hidden="true"
                  />
                )}
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}

            <div className="ml-auto flex items-center gap-2">
              <span
                className="hidden text-[11px] text-muted-foreground/70 sm:inline"
                aria-hidden="true"
              >
                {value.length > WORD_LIMIT_HINT ? (
                  <span className="text-warning">
                    {value.length} chars — shorter briefs build better
                  </span>
                ) : (
                  <>
                    <kbd className="rounded border border-border/70 bg-background/60 px-1.5 py-0.5 font-sans text-[10px]">
                      ⌘
                    </kbd>
                    <span className="mx-0.5">+</span>
                    <kbd className="rounded border border-border/70 bg-background/60 px-1.5 py-0.5 font-sans text-[10px]">
                      ↵
                    </kbd>
                  </>
                )}
              </span>
              <motion.button
                type="submit"
                disabled={!canSubmit}
                whileTap={canSubmit ? { scale: 0.94 } : undefined}
                aria-label={authed ? "Build it" : "Build it free"}
                className={cn(
                  "home-send relative flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-foreground transition-all",
                  canSubmit ? "home-send--ready" : "cursor-not-allowed opacity-50",
                )}
              >
                {starting ? (
                  <>
                    <AgentOrb state="composing" />
                    Starting
                  </>
                ) : (
                  <>
                    <span className="hidden sm:inline">
                      {authed ? "Build it" : "Build it free"}
                    </span>
                    <ArrowUp className="h-4 w-4" />
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </form>
      </motion.div>

      {/* ── Suggestions ──────────────────────────────────────── */}
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.85, ease: EASE }}
        className="mt-4 flex flex-wrap items-center justify-center gap-2"
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {suggestions.map((s, i) => (
            <motion.button
              key={s.text}
              type="button"
              layout
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.35, delay: i * 0.04, ease: EASE }}
              onClick={() => pick(s.text)}
              className="home-chip group flex max-w-full items-center gap-2 rounded-full border border-border/70 bg-background/55 py-1.5 pl-2.5 pr-3.5 text-xs text-muted-foreground backdrop-blur transition-colors hover:border-primary/50 hover:text-foreground"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6">
                <s.icon className="h-3 w-3" />
              </span>
              <span className="truncate">{s.text}</span>
            </motion.button>
          ))}
        </AnimatePresence>
        <button
          type="button"
          onClick={() => setPage((p) => p + 1)}
          aria-label="Show other example briefs"
          title="Show other example briefs"
          className="group flex h-8 w-8 items-center justify-center rounded-full border border-border/70 bg-background/55 text-muted-foreground backdrop-blur transition-colors hover:border-primary/50 hover:text-foreground"
        >
          <Shuffle className="h-3.5 w-3.5 transition-transform duration-500 group-hover:rotate-180" />
        </button>
      </motion.div>
    </div>
  );
}
