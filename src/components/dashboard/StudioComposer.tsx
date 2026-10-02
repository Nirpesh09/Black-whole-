import {
  useCallback,
  useEffect,
  useRef,
  type ChangeEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Brain, Loader2, Paperclip, Rocket } from "lucide-react";
import { ModelPicker } from "@/components/agent/ModelPicker";
import type { BuildMode, ReasoningLevel } from "@/hooks/use-build-preferences";
import { EASE, SNAP_SPRING } from "./studio-motion";

const MODES: { id: BuildMode; label: string; hint: string }[] = [
  { id: "build", label: "Build", hint: "Go straight to a working site" },
  { id: "plan", label: "Plan", hint: "Research and outline before building" },
];

const REASONING: { id: ReasoningLevel; label: string }[] = [
  { id: "standard", label: "Standard" },
  { id: "deep", label: "Deep" },
  { id: "expert", label: "Expert" },
];

/** Comfortable target for a primary action, without letting the bar dominate. */
const MAX_CHARACTERS = 4000;

export type StudioComposerProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  creating: boolean;
  modelId: string;
  onModelChange: (id: string) => void;
  mode: BuildMode;
  onModeChange: (mode: BuildMode) => void;
  reasoning: ReasoningLevel;
  onReasoningChange: (level: ReasoningLevel) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
};

export function StudioComposer({
  value,
  onChange,
  onSubmit,
  creating,
  modelId,
  onModelChange,
  mode,
  onModeChange,
  reasoning,
  onReasoningChange,
  textareaRef,
}: StudioComposerProps) {
  const localRef = useRef<HTMLTextAreaElement | null>(null);
  const setRef = useCallback(
    (node: HTMLTextAreaElement | null) => {
      localRef.current = node;
      if (typeof textareaRef === "function") {
        (textareaRef as unknown as (n: HTMLTextAreaElement | null) => void)(node);
      } else {
        textareaRef.current = node;
      }
    },
    [textareaRef],
  );

  const trimmed = value.trim();
  const ready = trimmed.length > 0 && !creating;
  const overLimit = value.length > MAX_CHARACTERS;
  const activeMode = MODES.find((m) => m.id === mode) ?? MODES[0];

  // Grow with the brief instead of scrolling inside a fixed box. Capped so a
  // very long brief pushes the page rather than swallowing the viewport.
  useEffect(() => {
    const node = localRef.current;
    if (!node) return;
    node.style.height = "0px";
    const next = Math.min(node.scrollHeight, 320);
    node.style.height = `${next}px`;
  }, [value]);

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter inserts a newline; ⌘/Ctrl + Enter is the "send it" gesture.
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      if (ready && !overLimit) onSubmit();
    }
  }

  return (
    <motion.form
      className="studio-composer studio-ring relative"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !overLimit) onSubmit();
      }}
      initial={{ opacity: 0, y: 28, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.85, ease: EASE, delay: 0.12 }}
    >
      <label htmlFor="studio-prompt" className="sr-only">
        Describe what you want to build
      </label>
      <textarea
        id="studio-prompt"
        ref={setRef}
        value={value}
        onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
          onChange(event.target.value.slice(0, MAX_CHARACTERS))
        }
        onKeyDown={handleKeyDown}
        placeholder="Describe the site you want — a SaaS landing page, a portfolio, a booking flow…"
        rows={3}
        spellCheck
        autoFocus
        aria-describedby="studio-composer-hint"
        className="studio-scroll max-h-80 w-full resize-none bg-transparent px-6 pb-2 pt-6 text-[17px] leading-[1.65] text-[#f2f7fa] outline-none placeholder:text-[#5d707a] sm:px-7 sm:text-[19px]"
      />

      <div className="flex flex-wrap items-center gap-2 border-t border-[rgba(145,213,225,0.12)] px-3 py-3 sm:px-4">
        <button
          type="button"
          aria-label="Attach a file or reference"
          className="group inline-flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-medium text-[#8fa3ad] transition-colors hover:bg-white/[0.06] hover:text-[#e8f3f7]"
        >
          <Paperclip className="h-4 w-4 transition-transform duration-300 group-hover:-rotate-12" />
          <span className="hidden sm:inline">Attach</span>
        </button>

        {/* Mode — a real segmented control, not two buttons in a box. */}
        <div
          className="relative flex items-center rounded-lg border border-[rgba(145,213,225,0.14)] bg-black/30 p-0.5"
          role="radiogroup"
          aria-label="Build mode"
        >
          {MODES.map((item) => {
            const selected = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={selected}
                title={item.hint}
                onClick={() => onModeChange(item.id)}
                className={`relative rounded-[6px] px-3 py-1.5 text-[13px] font-medium transition-colors duration-200 ${
                  selected ? "text-[#031014]" : "text-[#8fa3ad] hover:text-[#dbe9ef]"
                }`}
              >
                {selected && (
                  <motion.span
                    layoutId="studio-mode-pill"
                    className="absolute inset-0 rounded-[6px] bg-[#38d9f5]"
                    transition={SNAP_SPRING}
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Reasoning */}
        <label className="relative inline-flex items-center">
          <span className="sr-only">Reasoning level</span>
          <Brain
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#6d818b]"
            aria-hidden="true"
          />
          <select
            value={reasoning}
            onChange={(event) => onReasoningChange(event.target.value as ReasoningLevel)}
            className="h-9 cursor-pointer appearance-none rounded-lg border border-[rgba(145,213,225,0.14)] bg-black/30 pl-8 pr-7 text-[13px] font-medium text-[#cfe0e8] outline-none transition-colors hover:border-[rgba(145,213,225,0.28)] focus:border-[#38d9f5]/60"
          >
            {REASONING.map((item) => (
              <option key={item.id} value={item.id} className="bg-[#0b1013] text-[#e6f1f5]">
                {item.label}
              </option>
            ))}
          </select>
          <svg
            className="pointer-events-none absolute right-2.5 h-3 w-3 text-[#6d818b]"
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2.5 4.5 6 8l3.5-3.5"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </label>

        <ModelPicker value={modelId} onChange={onModelChange} />

        <div className="ml-auto flex items-center gap-3">
          <span
            id="studio-composer-hint"
            className={`hidden font-mono text-[11px] tabular-nums transition-colors sm:inline ${
              overLimit ? "text-[#ff6b8a]" : "text-[#5d707a]"
            }`}
          >
            {overLimit ? "Too long" : `${value.length}/${MAX_CHARACTERS}`}
          </span>

          <motion.button
            type="submit"
            disabled={!ready || overLimit}
            whileHover={ready && !overLimit ? { scale: 1.04, y: -1 } : undefined}
            whileTap={ready && !overLimit ? { scale: 0.97 } : undefined}
            aria-label="Start building"
            className="relative inline-flex h-10 items-center gap-2 overflow-hidden rounded-xl bg-[#38d9f5] px-4 text-[14px] font-semibold text-[#031014] shadow-[0_0_28px_-6px_rgba(56,217,245,0.8)] transition-all disabled:cursor-not-allowed disabled:bg-[#1d2a30] disabled:text-[#5d707a] disabled:shadow-none"
          >
            {creating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span className="hidden sm:inline">Launching</span>
              </>
            ) : (
              <>
                <Rocket className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Launch</span>
                <ArrowUp className="h-4 w-4 sm:hidden" aria-hidden="true" />
              </>
            )}
          </motion.button>
        </div>
      </div>

      {/* A hairline of light that only exists while a build is being launched. */}
      <AnimatePresence>
        {creating && (
          <motion.div
            className="studio-launching absolute inset-x-0 bottom-0 h-px"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          />
        )}
      </AnimatePresence>

      <p className="px-6 pb-4 pt-2 text-[11px] text-[#5d707a] sm:px-7">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={activeMode.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="inline-block"
          >
            {activeMode.hint} · <kbd className="font-sans text-[#7f939d]">⌘</kbd> +{" "}
            <kbd className="font-sans text-[#7f939d]">Enter</kbd> to launch
          </motion.span>
        </AnimatePresence>
      </p>
    </motion.form>
  );
}
