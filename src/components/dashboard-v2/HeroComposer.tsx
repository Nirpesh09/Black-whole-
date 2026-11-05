import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Sparkles,
  Rocket,
  Hammer,
  ListChecks,
  Brain,
  Paperclip,
  Mic,
  ChevronDown,
  CornerDownLeft,
  Monitor,
  Smartphone,
  LayoutTemplate,
} from "lucide-react";
import { CreditPill } from "@/components/agent/CreditPill";
import type { BuildMode, ReasoningLevel } from "@/hooks/use-build-preferences";
import { AnimatedButton } from "./AnimatedButton";
import { STUDIO_EASE } from "./motion";

/* Speech recognition helper */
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

/**
 * What the user is actually building. Shown as Emergent-style chips at the top
 * of the composer, and handed to the agent as an explicit build-type line so it
 * knows which playbook to run instead of guessing from the wording.
 */
export const BUILD_TYPES = [
  {
    id: "web",
    label: "Web application",
    icon: Monitor,
    hint: "Multi-screen product with navigation, data and real state",
    brief:
      "Build type: Web application — a multi-screen product with real navigation, persistent state, a data layer and auth-ready screens. Build the working app shell first, then each screen.",
  },
  {
    id: "mobile",
    label: "Mobile application",
    icon: Smartphone,
    hint: "Phone-first, thumb-reachable, installable",
    brief:
      "Build type: Mobile application — design phone-first for a 390px viewport with bottom navigation, thumb-reachable primary actions, native-feeling transitions and an installable web-app manifest. Every desktop view is secondary.",
  },
  {
    id: "landing",
    label: "Landing page",
    icon: LayoutTemplate,
    hint: "One page that converts visitors",
    brief:
      "Build type: Landing page — a single scrolling page built to convert: one clear hero promise, proof, features, pricing, FAQ and a strong final call to action. No app navigation, no dead links.",
  },
] as const;

export type BuildTypeId = (typeof BUILD_TYPES)[number]["id"];

const MODES: { id: BuildMode; label: string; icon: typeof Hammer; hint: string }[] = [
  { id: "build", label: "Build", icon: Hammer, hint: "Generate code straight away" },
  { id: "plan", label: "Plan", icon: ListChecks, hint: "Outline and inspect steps first" },
];

const REASONING_LEVELS: { id: ReasoningLevel; label: string }[] = [
  { id: "standard", label: "Standard" },
  { id: "deep", label: "Deep" },
  { id: "expert", label: "Expert" },
];

const MAX_CHARACTERS = 4000;

export interface HeroComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  creating: boolean;
  mode: BuildMode;
  onModeChange: (mode: BuildMode) => void;
  reasoning: ReasoningLevel;
  onReasoningChange: (level: ReasoningLevel) => void;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  placeholder?: string;
  extraControls?: ReactNode;
  buildType?: BuildTypeId;
  onBuildTypeChange?: (id: BuildTypeId) => void;
}

export function HeroComposer({
  value,
  onChange,
  onSubmit,
  creating,
  mode,
  onModeChange,
  reasoning,
  onReasoningChange,
  textareaRef,
  placeholder = "Describe what you want to exist. We'll plan, build, and publish it…",
  extraControls,
  buildType,
  onBuildTypeChange,
}: HeroComposerProps) {
  const localRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const reduceMotion = useReducedMotion();

  const [isFocused, setIsFocused] = useState(false);
  const [particles, setParticles] = useState<{ id: number; x: number; y: number; color: string; rotate: number; scale: number; isStar: boolean }[]>([]);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const baseSpeechRef = useRef("");

  const trimmed = value.trim();
  const ready = trimmed.length > 0 && !creating;
  const overLimit = value.length > MAX_CHARACTERS;

  // Auto-grow textarea
  const updateHeight = useCallback(() => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = "0px";
    const next = Math.min(Math.max(el.scrollHeight, 60), 280);
    el.style.height = `${next}px`;
  }, []);

  useEffect(() => {
    updateHeight();
  }, [value, updateHeight]);

  // Speech recognition check
  useEffect(() => {
    setSpeechSupported(!!getSpeechRecognition());
    return () => recRef.current?.stop();
  }, []);

  // Sync ref with external reference
  const handleRef = useCallback(
    (node: HTMLTextAreaElement | null) => {
      localRef.current = node;
      if (textareaRef && typeof textareaRef === "object") {
        (textareaRef as any).current = node;
      }
    },
    [textareaRef]
  );

  function triggerParticleBurst() {
    if (reduceMotion) return;
    const colors = ["#6366f1", "#0284c7", "#a855f7", "#10b981", "#f59e0b"];
    const burst = Array.from({ length: 20 }, (_, i) => ({
      id: Date.now() + i,
      x: (Math.random() - 0.5) * 200,
      y: -Math.random() * 120 - 20,
      color: colors[Math.floor(Math.random() * colors.length)]!,
      rotate: Math.random() * 360,
      scale: Math.random() * 1.5 + 0.5,
      isStar: Math.random() > 0.6,
    }));
    
    const ring = Array.from({ length: 8 }, (_, i) => {
      const angle = (i / 8) * Math.PI * 2;
      return {
        id: Date.now() + 100 + i,
        x: Math.cos(angle) * 80,
        y: Math.sin(angle) * 80 - 20,
        color: colors[i % colors.length]!,
        rotate: 0,
        scale: 1,
        isStar: false,
      };
    });
    
    setParticles([...burst, ...ring]);
    setTimeout(() => setParticles([]), 900);
  }

  function handleFormSubmit() {
    if (!ready || overLimit) return;
    triggerParticleBurst();
    onSubmit();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleFormSubmit();
    }
  }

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
    baseSpeechRef.current = value ? `${value.trimEnd()} ` : "";
    rec.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i]![0]!.transcript;
      }
      onChange((baseSpeechRef.current + transcript).slice(0, MAX_CHARACTERS));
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

  function handleAttachFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    const names = files.map((f) => f.name).join(", ");
    const next = value ? `${value.trimEnd()}\n\nAttached: ${names}` : `Attached: ${names}`;
    onChange(next.slice(0, MAX_CHARACTERS));
    e.target.value = "";
  }

  return (
    <motion.div 
      className="relative w-full max-w-[800px] mx-auto"
      animate={{
        y: isFocused ? -4 : 0,
        scale: isFocused ? 1.005 : 1
      }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
    >
      {/* Outer ambient glow halo that illuminates on focus */}
      <motion.div
        className="pointer-events-none absolute -inset-2 rounded-[32px] blur-xl transition-opacity duration-500"
        animate={isFocused ? {
          opacity: 0.7,
          scale: [1, 1.02, 1],
        } : {
          opacity: 0.25,
          scale: 0.99,
        }}
        transition={{ 
          duration: isFocused ? 4 : 0.4, 
          repeat: isFocused ? Infinity : 0,
          ease: "easeInOut" 
        }}
        style={{
          background:
            "linear-gradient(135deg, rgba(99,102,241,0.2) 0%, rgba(14,165,233,0.18) 50%, rgba(168,85,247,0.15) 100%)",
        }}
        aria-hidden="true"
      />

      {/* Main Glass Shell */}
      <div
        className={`relative rounded-[28px] p-[1px] transition-all duration-300 ${
          isFocused 
            ? "shadow-[0_20px_50px_-10px_rgba(99,102,241,0.18)]" 
            : "shadow-[0_16px_40px_-12px_rgba(15,23,42,0.08)] hover:shadow-[0_16px_40px_-12px_rgba(15,23,42,0.12)]"
        }`}
      >
        {!isFocused && <div className="absolute inset-0 rounded-[28px] border border-slate-200/90 pointer-events-none" />}
        {isFocused && (
          <div className="absolute inset-0 rounded-[28px] overflow-hidden">
            <div className="absolute -inset-[100%] animate-[spin_12s_linear_infinite]" 
                 style={{ background: 'conic-gradient(from 0deg, transparent 0%, rgba(99,102,241,0.55) 20%, rgba(14,165,233,0.45) 35%, transparent 50%, rgba(168,85,247,0.5) 70%, transparent 100%)' }} 
            />
          </div>
        )}
        <div className="relative rounded-[27px] bg-white/95 backdrop-blur-2xl">
          <div className="p-5 sm:p-6 pb-4">
            <label htmlFor="hero-prompt-input" className="sr-only">
              {placeholder}
            </label>
            {onBuildTypeChange && (
              <div
                className="mb-3 flex flex-wrap items-center gap-1.5"
                role="radiogroup"
                aria-label="What are you building?"
              >
                {BUILD_TYPES.map((t) => {
                  const active = buildType === t.id;
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      title={t.hint}
                      onClick={() => onBuildTypeChange(t.id)}
                      className={`group inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-all duration-200 ${
                        active
                          ? "border-indigo-300 bg-indigo-50 text-indigo-700 shadow-[0_1px_2px_rgba(79,70,229,0.15)]"
                          : "border-slate-200 bg-white/70 text-slate-500 hover:border-slate-300 hover:bg-white hover:text-slate-800"
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 ${active ? "text-indigo-500" : "text-slate-400"}`} />
                      {t.label}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="relative">
              <textarea
                id="hero-prompt-input"
                ref={handleRef}
                value={value}
                onChange={(e) => onChange(e.target.value.slice(0, MAX_CHARACTERS))}
                onKeyDown={handleKeyDown}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                placeholder={placeholder}
                rows={2}
                className="w-full resize-none bg-transparent font-sans text-base sm:text-[18px] leading-relaxed text-slate-900 placeholder:text-slate-400 outline-none"
              />
              {isFocused && value.length === 0 && (
                <motion.div
                  className="absolute top-[3px] left-[1px] w-[2px] h-[22px] bg-indigo-500 pointer-events-none"
                  animate={{ opacity: [1, 0] }}
                  transition={{ duration: 1.1, repeat: Infinity, ease: "linear" }}
                />
              )}
            </div>

            {/* Action Row */}
            <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
              {/* Left Controls: Attach, Mode, Reasoning, Model */}
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {/* Attach Button */}
                <AnimatedButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  icon={<Paperclip className="h-3.5 w-3.5 text-slate-500" />}
                  className="text-slate-600 hover:text-slate-900 text-xs font-medium"
                >
                  <span className="hidden sm:inline">Attach</span>
                </AnimatedButton>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={handleAttachFiles}
                  aria-hidden="true"
                />

                {/* Mode Segmented Control */}
                <div
                  className="flex items-center p-0.5 rounded-full bg-slate-100/90 border border-slate-200/70"
                  role="radiogroup"
                  aria-label="Build Mode"
                >
                  {MODES.map((item) => {
                    const active = mode === item.id;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        title={item.hint}
                        onClick={() => onModeChange(item.id)}
                        className="relative px-3 py-1 rounded-full text-xs font-semibold transition-colors duration-200 outline-none focus-visible:ring-1 focus-visible:ring-indigo-500"
                      >
                        {active && (
                          <motion.div
                            layoutId="composer-mode-pill"
                            initial={{ scale: 1 }}
                            animate={{ scale: [1, 1.05, 1] }}
                            className="absolute inset-0 rounded-full bg-white shadow-[0_1px_4px_rgba(15,23,42,0.12),0_0_8px_rgba(99,102,241,0.2)] border border-slate-200/60"
                            transition={{ type: "spring", stiffness: 450, damping: 30 }}
                          />
                        )}
                        <span
                          className={`relative z-10 flex items-center gap-1.5 ${
                            active ? "text-indigo-600 font-bold" : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          <Icon className="h-3 w-3" />
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Reasoning Selector */}
                <div className="relative inline-flex items-center">
                  <Brain className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={reasoning}
                    onChange={(e) => onReasoningChange(e.target.value as ReasoningLevel)}
                    aria-label="Reasoning level"
                    className="h-7 pl-7 pr-6 rounded-full bg-slate-100/80 border border-slate-200/70 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-200/60 transition-colors cursor-pointer appearance-none"
                  >
                    {REASONING_LEVELS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-slate-400" />
                </div>

                {/* Credits (no model picker — routing is invisible) */}
                <CreditPill />

                {/* Speech Dictation */}
                {speechSupported && (
                  <AnimatedButton
                    type="button"
                    variant={listening ? "glow" : "ghost"}
                    size="icon-sm"
                    onClick={toggleVoice}
                    aria-label={listening ? "Stop recording" : "Dictate prompt"}
                    title={listening ? "Stop recording" : "Dictate prompt"}
                    className={listening ? "ring-2 ring-red-500 text-red-600 animate-pulse" : ""}
                  >
                    <Mic className="h-3.5 w-3.5" />
                  </AnimatedButton>
                )}

                {extraControls}
              </div>

              {/* Right Controls: Character counter & The Woken-Up Launch Button */}
              <div className="relative flex items-center gap-3 ml-auto">
                {/* Character Limit */}
                <span
                  className={`hidden sm:inline text-[11px] tabular-nums font-medium ${
                    overLimit ? "text-red-600 font-bold" : "text-slate-400"
                  }`}
                >
                  {value.length}/{MAX_CHARACTERS}
                </span>

                {/* Particle Burst Container */}
                <AnimatePresence>
                  {particles.map((p) => (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 1, scale: 0, x: 0, y: 0, rotate: 0 }}
                      animate={{
                        opacity: 0,
                        scale: p.scale,
                        x: p.x,
                        y: p.y,
                        rotate: p.rotate,
                      }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.8, ease: STUDIO_EASE }}
                      className={`pointer-events-none absolute left-1/2 top-1/2 flex items-center justify-center ${p.isStar ? "text-lg leading-none" : "h-2 w-2 rounded-full"}`}
                      style={p.isStar ? { color: p.color } : { backgroundColor: p.color }}
                    >
                      {p.isStar && "★"}
                    </motion.div>
                  ))}
                </AnimatePresence>

                {/* The "Waking Up" Launch Button */}
                <div className="relative">
                  {ready && (
                    <div className="absolute -inset-1 rounded-full overflow-hidden pointer-events-none opacity-50 z-0">
                      <div className="absolute -inset-[100%] animate-[spin_4s_linear_infinite]" 
                           style={{ background: 'conic-gradient(from 0deg, transparent, rgba(99,102,241,0.4) 50%, transparent)' }} 
                      />
                    </div>
                  )}
                  <motion.div whileHover={ready ? { scale: 1.05 } : {}} transition={{ type: "spring", stiffness: 400, damping: 10 }} className="relative z-10">
                    <AnimatedButton
                      type="button"
                      variant={ready ? "accent" : "secondary"}
                      size="md"
                      onClick={handleFormSubmit}
                      disabled={!ready || overLimit}
                      loading={creating}
                      icon={
                        creating ? undefined : ready ? (
                          <motion.div animate={{ y: [0, -2, 0] }} transition={{ duration: 2, repeat: Infinity }}>
                            <Rocket className="h-4 w-4" />
                          </motion.div>
                        ) : (
                          <Sparkles className="h-4 w-4 text-slate-400" />
                        )
                      }
                      className={`px-5 font-bold transition-all duration-300 ${
                        ready
                          ? "ring-2 ring-indigo-400/50 shadow-[0_4px_24px_-2px_rgba(99,102,241,0.45)] animate-[pulse_3s_ease-in-out_infinite]"
                          : "text-slate-400 border-slate-200/80 bg-slate-50"
                      }`}
                    >
                      {creating ? "Launching…" : ready ? "Launch App" : "Ready"}
                    </AnimatedButton>
                  </motion.div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer hint */}
      <div className="mt-2.5 flex items-center justify-center gap-2 text-[12px] text-slate-500 font-medium">
        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 border border-slate-200/60">
          <CornerDownLeft className="h-3 w-3" />
          ⌘ + Enter
        </span>
        <span>to launch immediately</span>
        <span className="text-slate-300">·</span>
        <span>Black Whole handles full stack planning, code & preview</span>
      </div>
    </motion.div>
  );
}
