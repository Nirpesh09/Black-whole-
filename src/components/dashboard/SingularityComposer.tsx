import {
  useCallback,
  useEffect,
  useRef,
  type ChangeEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { motion } from "framer-motion";
import { Brain, Loader2, Paperclip, Rocket } from "lucide-react";
import { ModelPicker } from "@/components/agent/ModelPicker";
import type { BuildMode, ReasoningLevel } from "@/hooks/use-build-preferences";
import { EASE } from "./studio-motion";

const MODES: { id: BuildMode; label: string; hint: string }[] = [
  { id: "build", label: "Build", hint: "Go straight to a working site" },
  { id: "plan", label: "Plan", hint: "Research and outline before building" },
];

const REASONING: { id: ReasoningLevel; label: string }[] = [
  { id: "standard", label: "Standard" },
  { id: "deep", label: "Deep" },
  { id: "expert", label: "Expert" },
];

const MAX_CHARACTERS = 4000;

export type SingularityComposerProps = {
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

/**
 * The singularity composer — the single unmissable point of the dashboard.
 * A glass slab suspended in the event horizon, with a slow bolt of light
 * orbiting its border and everything you need to launch one keystroke away.
 */
export function SingularityComposer({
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
}: SingularityComposerProps) {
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

  useEffect(() => {
    const node = localRef.current;
    if (!node) return;
    node.style.height = "0px";
    const next = Math.min(node.scrollHeight, 320);
    node.style.height = `${next}px`;
  }, [value]);

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      if (ready && !overLimit) onSubmit();
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.9, ease: EASE, delay: 0.15 }}
      className="relative"
    >
      {/* Bloom beneath the bar — a whisper of the horizon's light under the slab. */}
      <div
        className="pointer-events-none absolute -inset-x-8 -top-10 bottom-2 -z-10 blur-3xl"
        aria-hidden="true"
      >
        <div
          className="h-44 w-full opacity-50"
          style={{
            background:
              "radial-gradient(60% 100% at 30% 0%, rgba(34,211,238,0.14), transparent 70%), radial-gradient(50% 100% at 75% 10%, rgba(139,92,246,0.16), transparent 70%), linear-gradient(rgba(0,0,0,0.45), transparent 80%)",
          }}
        />
      </div>

      <form
        className="bolt-border focus-within:bloom group/composer relative rounded-[24px]"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready && !overLimit) onSubmit();
        }}
      >
        <div className="relative overflow-hidden rounded-[26px] border border-white/[0.08] bg-gradient-to-b from-[rgba(12,16,23,0.92)] to-[rgba(3,5,8,0.97)] shadow-[0_50px_140px_-40px_rgba(0,0,0,0.95)] backdrop-blur-2xl">
          {/* Hairline of light along the top edge — the premium tell. */}
          <div
            className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
            aria-hidden="true"
          />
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
            placeholder="Describe your idea, we will bring it to life…"
            rows={3}
            spellCheck
            autoFocus
            aria-describedby="studio-composer-hint"
            className="studio-scroll max-h-80 w-full resize-none bg-transparent px-5 pb-2 pt-6 text-[16px] leading-[1.65] text-[#eef6fa] outline-none placeholder:text-[#70828e] sm:px-7 sm:pt-7 sm:text-[19px]"
          />

          <div className="flex flex-wrap items-center gap-2 px-3 pb-3.5 pt-2 sm:px-5">
            {/* Attach */}
            <button
              type="button"
              aria-label="Attach a file or reference"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 text-[13px] font-medium text-[#9fb0b9] transition-all hover:border-white/[0.14] hover:text-[#e8f3f7]"
            >
              <Paperclip className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Attach</span>
            </button>

            {/* Mode segmented control */}
            <div
              className="relative flex items-center rounded-xl border border-white/[0.07] bg-black/55 p-1"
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
                    className={`rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all duration-300 ${
                      selected
                        ? "bg-gradient-to-r from-[#22d3ee] to-[#8b5cf6] text-[#03131a] shadow-[0_0_20px_-4px_rgba(34,211,238,0.6)]"
                        : "text-[#8296a0] hover:text-[#dbe9ef]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Reasoning */}
            <label className="relative inline-flex items-center">
              <span className="sr-only">Reasoning level</span>
              <Brain
                className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#6d818b]"
                aria-hidden="true"
              />
              <select
                value={reasoning}
                onChange={(event) => onReasoningChange(event.target.value as ReasoningLevel)}
                className="h-10 cursor-pointer appearance-none rounded-xl border border-white/[0.08] bg-black/55 pl-9 pr-8 text-[13px] font-medium text-[#cfe0e8] outline-none transition-colors hover:border-white/[0.16] focus:border-[#22d3ee]/60"
              >
                {REASONING.map((item) => (
                  <option key={item.id} value={item.id} className="bg-[#0b1013] text-[#e6f1f5]">
                    {item.label}
                  </option>
                ))}
              </select>
              <svg
                className="pointer-events-none absolute right-3 h-3 w-3 text-[#6d818b]"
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
                className={`hidden text-[11px] font-medium tabular-nums sm:inline ${
                  overLimit ? "text-[#fb7185]" : "text-[#4d5f68]"
                }`}
              >
                {value.length}/{MAX_CHARACTERS}
              </span>
              <motion.button
                type="submit"
                disabled={!ready || overLimit}
                whileHover={ready ? { scale: 1.04 } : undefined}
                whileTap={ready ? { scale: 0.97 } : undefined}
                className={`relative inline-flex h-11 items-center gap-2 overflow-hidden rounded-xl px-6 text-[14px] font-bold tracking-wide transition-all duration-300 ${
                  ready
                    ? "launch-glow text-[#03131a]"
                    : "cursor-not-allowed bg-[#0b0f14] text-[#4d5f68]"
                }`}
              >
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Launching…
                  </>
                ) : (
                  <>
                    <Rocket className="h-4 w-4" aria-hidden="true" />
                    Launch
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </div>
      </form>

      <p
        id="studio-composer-hint"
        className="mt-3.5 text-center text-[12px] font-medium tracking-wide text-[#4d5f68]"
      >
        ⌘ + Enter to launch · Black Hole plans, builds and publishes it for you
      </p>
    </motion.div>
  );
}
