import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Plus,
  LayoutGrid,
  Palette,
  ArrowUp,
  File,
  Image as ImageIcon,
  List,
  LayoutTemplate,
  Zap,
  Scale,
  Lightbulb,
  Hammer,
  ListChecks,
  SlidersHorizontal,
  Mic,
  X,
  type LucideIcon,
} from "lucide-react";
import { useBuildPreferences, type BuildMode, type ReasoningLevel } from "@/hooks/use-build-preferences";
import { cn } from "@/lib/utils";

// Emergent-style box: big textarea, build-type tabs overlapping the top edge,
// a minimal bottom toolbar (+ / mic / send), and everything else — build mode,
// reasoning, layout, accent — one tap away in the Advanced Controls panel
// below the box. No model picker anywhere: the backend auto-selects the model.

const REASONING_META: Record<ReasoningLevel, LucideIcon> = {
  standard: Zap,
  deep: Scale,
  expert: Lightbulb,
};

const REASONING_OPTIONS: { id: ReasoningLevel; label: string; hint: string }[] = [
  { id: "standard", label: "Standard", hint: "Fast, good for most sites" },
  { id: "deep", label: "Deep", hint: "Thinks longer about structure" },
  { id: "expert", label: "Expert", hint: "Slowest, most careful" },
];

const MODE_OPTIONS: { id: BuildMode; label: string; hint: string; icon: LucideIcon }[] = [
  { id: "build", label: "Build", hint: "Go straight to a working site", icon: Hammer },
  { id: "plan", label: "Plan", hint: "Research and outline before building", icon: ListChecks },
];

export const DEFAULT_ACCENTS = ["#5c8dff", "#3a3a3f", "#ff7a5c", "#4fd1a5", "#c98bff"];

/** What the user is building. Used by the dashboard's build-type tabs. */
export const BUILD_TYPE_OPTIONS: { id: string; label: string; hint: string }[] = [
  { id: "web", label: "Web application", hint: "Multi-screen product with navigation and real state" },
  { id: "mobile", label: "Mobile application", hint: "Phone-first, thumb-reachable, installable" },
  { id: "landing", label: "Landing page", hint: "One page built to convert visitors" },
];

export interface PromptBarProps {
  /** Prompt text. Controlled — the surface owns the state. */
  value: string;
  onChange: (value: string) => void;
  /** Called with the trimmed prompt when the user submits. */
  onSubmit: (value: string) => void;
  /** True while the surface is working; disables submission. */
  sending?: boolean;
  /** Hard character cap (dashboard enforces 4000). */
  maxLength?: number;
  placeholder?: string;
  /** Extra controls rendered in the Advanced Controls panel. */
  extraControls?: ReactNode;
  /** Bar width preset: compact 620px, wide 760px. User-togglable. */
  defaultLayout?: "compact" | "wide";
  /** Build mode override (the dashboard owns this state). */
  mode?: BuildMode;
  onModeChange?: (mode: BuildMode) => void;
  /** Reasoning level override (the dashboard owns this state). */
  reasoning?: ReasoningLevel;
  onReasoningChange?: (level: ReasoningLevel) => void;
  /** Optional external textarea ref (the dashboard focuses it after renders). */
  externalTextareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  /** Where the user starts: web app, mobile app or landing page (opt-in). */
  buildType?: string;
  onBuildTypeChange?: (id: string) => void;
  /** The chip options. Defaults to BUILD_TYPES below. */
  buildTypeOptions?: { id: string; label: string; hint: string }[];
  className?: string;
}

/**
 * The site-wide prompt bar — one design everywhere a prompt is typed.
 * A tall textarea, build-type tabs straddling the top edge, and a minimal
 * toolbar: + for files and advanced controls, a real dictation mic where the
 * browser supports it, and a send pill that turns solid the moment there is
 * text. Build mode, reasoning, layout and accent live in the Advanced
 * Controls panel below the box. Everything on it does something real.
 */
export function PromptBar({
  value,
  onChange,
  onSubmit,
  sending = false,
  maxLength,
  placeholder = "What would you like to change or create?",
  extraControls,
  defaultLayout = "compact",
  mode: modeOverride,
  onModeChange,
  reasoning: reasoningOverride,
  onReasoningChange,
  externalTextareaRef,
  buildType,
  onBuildTypeChange,
  buildTypeOptions = BUILD_TYPE_OPTIONS,
  className,
}: PromptBarProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [layout, setLayout] = useState<"compact" | "wide">(defaultLayout);
  const [accent, setAccent] = useState(DEFAULT_ACCENTS[0]);

  const rootRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [acceptImagesOnly, setAcceptImagesOnly] = useState(false);

  const prefs = useBuildPreferences();
  const mode: BuildMode = modeOverride ?? prefs.mode;
  const setMode: (m: BuildMode) => void = onModeChange ?? prefs.setMode;
  const reasoning: ReasoningLevel = reasoningOverride ?? prefs.reasoning;
  const setReasoning: (r: ReasoningLevel) => void = onReasoningChange ?? prefs.setReasoning;

  const trimmed = value.trim();
  const overLimit = maxLength !== undefined && value.length > maxLength;
  const ready = trimmed.length > 0 && !sending && !overLimit;

  const update = useCallback(
    (next: string) => {
      onChange(maxLength !== undefined ? next.slice(0, maxLength) : next);
    },
    [onChange, maxLength],
  );

  /* Close the + menu on outside pointer press, and on Escape. */
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setAddOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAddOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  const handleSubmit = () => {
    if (!ready) return;
    onSubmit(trimmed);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
    }
  };

  /* Auto-grow between one and ~10 lines. */
  const setRef = useCallback(
    (node: HTMLTextAreaElement | null) => {
      textareaRef.current = node;
      if (externalTextareaRef && typeof externalTextareaRef === "object") {
        externalTextareaRef.current = node;
      }
    },
    [externalTextareaRef],
  );

  const grow = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 26), 300)}px`;
  }, []);
  useEffect(grow, [value, grow]);

  /* Dictation — real speech recognition where the browser supports it.
     The button is hidden entirely when it is not supported. */
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<{
    stop: () => void;
    start: () => void;
    onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
    onend: (() => void) | null;
    onerror: (() => void) | null;
    lang: string;
    interimResults: boolean;
    continuous: boolean;
  } | null>(null);
  const speechSupported =
    typeof window !== "undefined" &&
    ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);

  const toggleDictation = useCallback(() => {
    if (!speechSupported) return;
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    const SpeechRecognitionCtor =
      (window as unknown as Record<string, unknown>).SpeechRecognition ??
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (typeof SpeechRecognitionCtor !== "function") return;
    const rec = new (SpeechRecognitionCtor as new () => {
      stop: () => void;
      start: () => void;
      onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onend: (() => void) | null;
      onerror: (() => void) | null;
      lang: string;
      interimResults: boolean;
      continuous: boolean;
    })();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (transcript) {
        update(value ? `${value.trimEnd()} ${transcript}` : transcript);
      }
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }, [listening, speechSupported, update, value]);

  /* Stop dictation when the bar unmounts. */
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        /* already stopped */
      }
    };
  }, []);

  /* "Add" menu — a real file picker; picked files are referenced in the prompt. */
  const openFilePicker = (imagesOnly: boolean) => {
    setAcceptImagesOnly(imagesOnly);
    setAddOpen(false);
    fileRef.current?.click();
  };

  const handleFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;
    const names = files.map((f) => f.name).join(", ");
    update(value ? `${value.trimEnd()}\n\nAttached: ${names}` : `Attached: ${names}`);
    event.target.value = "";
  };

  return (
    <div
      ref={rootRef}
      style={{ ["--pb-accent" as string]: accent }}
      className={cn(
        "relative mx-auto w-full",
        layout === "wide" ? "max-w-[1000px]" : "max-w-[780px]",
        className,
      )}
    >
      {/* Build-type tabs straddling the top edge (dashboard only). */}
      {onBuildTypeChange && (
        <div className="relative z-20 mb-[-14px] flex justify-center px-2">
          <div
            role="radiogroup"
            aria-label="What are you building?"
            className="flex flex-wrap justify-center gap-1.5"
          >
            {buildTypeOptions.map((t) => {
              const active = buildType === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  title={t.hint}
                  onClick={() => onBuildTypeChange(t.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-all duration-200",
                    active
                      ? "border-foreground/25 bg-foreground text-background shadow-md"
                      : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                  )}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* The box. */}
      <div className="relative z-10 overflow-hidden rounded-[24px] border border-border/70 bg-card text-card-foreground shadow-[0_1px_2px_rgba(0,0,0,0.05),0_18px_50px_-24px_rgba(0,0,0,0.45)] ring-1 ring-black/[0.02] transition-shadow duration-500 focus-within:shadow-[0_1px_2px_rgba(0,0,0,0.05),0_22px_60px_-24px_rgba(99,102,241,0.35)]">
        <div className="p-5 pb-4 sm:p-6 sm:pb-4">
          <label htmlFor="prompt-bar-input" className="sr-only">
            {placeholder}
          </label>
          <textarea
            id="prompt-bar-input"
            ref={setRef}
            value={value}
            onChange={(event) => update(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            rows={1}
            aria-label={placeholder}
            aria-invalid={overLimit}
            className="mb-4 min-h-[140px] max-h-[320px] w-full resize-none overflow-y-auto bg-transparent text-[16.5px] leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Add */}
            <div className="relative">
              <button
                type="button"
                aria-label="Add files and options"
                aria-expanded={addOpen}
                onClick={() => setAddOpen((open) => !open)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus size={20} />
              </button>
              {addOpen && (
                <div className="absolute left-0 top-11 z-10 min-w-[200px] rounded-2xl border border-border bg-popover p-1.5 shadow-xl">
                  <MenuItem
                    icon={File}
                    label="Upload file"
                    onClick={() => openFilePicker(false)}
                  />
                  <MenuItem
                    icon={ImageIcon}
                    label="Import an image"
                    onClick={() => openFilePicker(true)}
                  />
                  <div className="mx-2 my-1 h-px bg-border" />
                  <MenuItem
                    icon={SlidersHorizontal}
                    label="Advanced controls"
                    onClick={() => {
                      setAddOpen(false);
                      setAdvancedOpen(true);
                    }}
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Dictation */}
              {speechSupported && (
                <button
                  type="button"
                  aria-label={listening ? "Stop dictation" : "Dictate"}
                  aria-pressed={listening}
                  title={listening ? "Stop dictation" : "Dictate"}
                  onClick={toggleDictation}
                  className={cn(
                    "flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    listening ? "bg-red-500/10 text-red-500 prompt-bar-mic-recording" : "text-foreground",
                  )}
                >
                  <Mic size={18} />
                </button>
              )}

              {/* Send */}
              <button
                type="button"
                aria-label="Send"
                aria-disabled={!ready}
                onClick={handleSubmit}
                disabled={!ready}
                className={cn(
                  "flex h-10 items-center justify-center rounded-full px-4 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  ready
                    ? "bg-foreground text-background hover:bg-foreground/85"
                    : "cursor-not-allowed bg-foreground/10 text-foreground/30",
                  sending && "animate-pulse",
                )}
              >
                <ArrowUp size={16} />
              </button>
            </div>
          </div>
        </div>

        <input
          ref={fileRef}
          type="file"
          multiple
          accept={acceptImagesOnly ? "image/*" : undefined}
          onChange={handleFiles}
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
        />
      </div>

      {/* Advanced Controls panel — same width as the box, below it. */}
      {advancedOpen && (
        <div className="relative z-10 mt-3 overflow-hidden rounded-[24px] border border-border/70 bg-card text-card-foreground shadow-[0_1px_2px_rgba(0,0,0,0.05),0_18px_50px_-24px_rgba(0,0,0,0.45)]">
          <div className="flex items-center justify-between px-5 pt-4 sm:px-6">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <SlidersHorizontal size={16} />
              Advanced Controls
            </div>
            <button
              type="button"
              aria-label="Close advanced controls"
              onClick={() => setAdvancedOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X size={16} />
            </button>
          </div>

          <div className="px-5 pb-5 pt-1 sm:px-6">
            {/* Build mode */}
            <div className="flex flex-col gap-2 border-b border-border/50 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[13px] font-medium">Build mode</div>
                <div className="text-xs text-muted-foreground">
                  {MODE_OPTIONS.find((m) => m.id === mode)?.hint}
                </div>
              </div>
              <div className="flex gap-1 rounded-full border border-border p-1">
                {MODE_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={mode === m.id}
                    title={m.hint}
                    onClick={() => setMode(m.id)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors",
                      mode === m.id
                        ? "bg-foreground text-background shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <m.icon size={14} />
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Reasoning level */}
            <div className="flex flex-col gap-2 border-b border-border/50 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[13px] font-medium">Reasoning level</div>
                <div className="text-xs text-muted-foreground">
                  {REASONING_OPTIONS.find((r) => r.id === reasoning)?.hint}
                </div>
              </div>
              <div className="flex gap-1 rounded-full border border-border p-1">
                {REASONING_OPTIONS.map((r) => {
                  const Icon = REASONING_META[r.id];
                  return (
                    <button
                      key={r.id}
                      type="button"
                      aria-pressed={reasoning === r.id}
                      title={r.hint}
                      onClick={() => setReasoning(r.id)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors",
                        reasoning === r.id
                          ? "bg-foreground text-background shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Icon size={14} />
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Layout */}
            <div className="flex flex-col gap-2 border-b border-border/50 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[13px] font-medium">Layout</div>
                <div className="text-xs text-muted-foreground">How wide the prompt bar is</div>
              </div>
              <div className="flex gap-1 rounded-full border border-border p-1">
                <button
                  type="button"
                  aria-pressed={layout === "compact"}
                  onClick={() => setLayout("compact")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors",
                    layout === "compact"
                      ? "bg-foreground text-background shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <List size={14} />
                  Compact bar
                </button>
                <button
                  type="button"
                  aria-pressed={layout === "wide"}
                  onClick={() => setLayout("wide")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors",
                    layout === "wide"
                      ? "bg-foreground text-background shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <LayoutTemplate size={14} />
                  Wide bar
                </button>
              </div>
            </div>

            {/* Accent */}
            <div className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[13px] font-medium">Accent color</div>
                <div className="text-xs text-muted-foreground">Recolors the bar glow</div>
              </div>
              <div className="flex gap-2">
                {DEFAULT_ACCENTS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Use ${c}`}
                    aria-pressed={accent === c}
                    onClick={() => setAccent(c)}
                    style={{ background: c }}
                    className={cn(
                      "h-5 w-5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      accent === c ? "ring-2 ring-foreground ring-offset-2 ring-offset-card" : "",
                    )}
                  />
                ))}
              </div>
            </div>

            {extraControls && (
              <div className="flex flex-wrap items-center gap-2 border-t border-border/50 pt-3.5">
                {extraControls}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function MenuItem({
  icon: Icon,
  label,
  hint,
  onClick,
  selected,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  onClick: () => void;
  selected?: boolean;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-popover-foreground transition-colors hover:bg-accent/10 hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon size={16} className="shrink-0" />
      <span className="flex flex-col">
        <span>{label}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}
