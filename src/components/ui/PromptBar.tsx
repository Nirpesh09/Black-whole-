import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Plus,
  LayoutGrid,
  Palette,
  ChevronDown,
  Mic,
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
  Orbit,
  type LucideIcon,
} from "lucide-react";
import { useBuildPreferences, type BuildMode, type ReasoningLevel } from "@/hooks/use-build-preferences";
import { cn } from "@/lib/utils";

type PanelId = "add" | "layout" | "color" | "mode" | "reasoning" | null;

/* ── Speech recognition (guarded, client-only) ────────────────────────── */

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
  /** Extra controls rendered beside the chips (e.g. the model picker). */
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
  /** When set, an orb button appears beside the mic and opens the voice agent. */
  onOrbClick?: () => void;
  className?: string;
}

/**
 * The site-wide prompt bar — one design everywhere a prompt is typed.
 * A slow arc of light orbits the rounded border (the "bolt"), the chips
 * expose the real build mode and reasoning level, the mic is real speech
 * recognition where the browser supports it, and the palette recolors
 * the orbit. Everything on it does something real.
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
  onOrbClick,
  className,
}: PromptBarProps) {
  const [openPanel, setOpenPanel] = useState<PanelId>(null);
  const [layout, setLayout] = useState<"compact" | "wide">(defaultLayout);
  const [accent, setAccent] = useState(DEFAULT_ACCENTS[0]);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const baseRef = useRef("");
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

  /* Close panels on outside pointer press, and on Escape. */
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpenPanel(null);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenPanel(null);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  /* Speech recognition availability + teardown. */
  useEffect(() => {
    setSpeechSupported(!!getSpeechRecognition());
    return () => recRef.current?.stop();
  }, []);

  const togglePanel = (id: PanelId) =>
    setOpenPanel((current) => (current === id ? null : id));

  const handleSubmit = () => {
    if (!ready) return;
    onSubmit(trimmed);
    setListening(false);
    recRef.current?.stop();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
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
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i]![0]!.transcript;
      }
      update(baseRef.current + transcript);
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

  /* "Add" panel — a real file picker; picked files are referenced in the prompt. */
  const openFilePicker = (imagesOnly: boolean) => {
    setAcceptImagesOnly(imagesOnly);
    setOpenPanel(null);
    fileRef.current?.click();
  };

  const handleFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;
    const names = files.map((f) => f.name).join(", ");
    update(value ? `${value.trimEnd()}\n\nAttached: ${names}` : `Attached: ${names}`);
    event.target.value = "";
  };

  const ModeIcon = MODE_OPTIONS.find((m) => m.id === mode)?.icon ?? Hammer;
  const ReasoningIcon = REASONING_META[reasoning];

  return (
    <div
      ref={rootRef}
      style={{ ["--pb-accent" as string]: accent }}
      className={cn(
        "prompt-bar-glow relative mx-auto w-full rounded-[24px] p-[2px] transition-[max-width] duration-500",
        layout === "wide" ? "max-w-[760px]" : "max-w-[620px]",
        className,
      )}
    >
      <div className="rounded-[22px] bg-muted p-5 pb-4">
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
          className="mb-6 max-h-[300px] w-full resize-none overflow-y-auto bg-transparent text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {/* Add */}
            <div className="relative">
              <button
                type="button"
                aria-label="Add files"
                aria-expanded={openPanel === "add"}
                onClick={() => togglePanel("add")}
                className="flex h-9 w-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus size={20} />
              </button>
              {openPanel === "add" && (
                <div className="absolute left-0 top-11 z-10 min-w-[180px] rounded-2xl bg-popover p-1.5 shadow-lg ring-1 ring-border">
                  <MenuItem
                    icon={File}
                    label="Import a file"
                    onClick={() => openFilePicker(false)}
                  />
                  <MenuItem
                    icon={ImageIcon}
                    label="Import an image"
                    onClick={() => openFilePicker(true)}
                  />
                </div>
              )}
            </div>

            {/* Layout */}
            <div className="relative">
              <button
                type="button"
                aria-label="Layout"
                aria-expanded={openPanel === "layout"}
                onClick={() => togglePanel("layout")}
                className="flex h-9 w-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LayoutGrid size={18} />
              </button>
              {openPanel === "layout" && (
                <div className="absolute left-0 top-11 z-10 min-w-[170px] rounded-2xl bg-popover p-1.5 shadow-lg ring-1 ring-border">
                  <MenuItem
                    icon={List}
                    label="Compact bar"
                    selected={layout === "compact"}
                    onClick={() => {
                      setLayout("compact");
                      setOpenPanel(null);
                    }}
                  />
                  <MenuItem
                    icon={LayoutTemplate}
                    label="Wide bar"
                    selected={layout === "wide"}
                    onClick={() => {
                      setLayout("wide");
                      setOpenPanel(null);
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {/* Build mode */}
            <div className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={openPanel === "mode"}
                onClick={() => togglePanel("mode")}
                title={MODE_OPTIONS.find((m) => m.id === mode)?.hint}
                className="mx-1 flex items-center gap-1 rounded-full bg-secondary px-3 py-1.5 text-sm text-secondary-foreground transition-colors hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ModeIcon size={14} />
                {MODE_OPTIONS.find((m) => m.id === mode)?.label}
                <ChevronDown size={15} />
              </button>
              {openPanel === "mode" && (
                <div
                  role="listbox"
                  aria-label="Build mode"
                  className="absolute left-1/2 top-11 z-10 min-w-[240px] -translate-x-1/2 rounded-2xl bg-popover p-1.5 shadow-lg ring-1 ring-border"
                >
                  {MODE_OPTIONS.map((m) => (
                    <MenuItem
                      key={m.id}
                      icon={m.icon}
                      label={m.label}
                      hint={m.hint}
                      selected={m.id === mode}
                      onClick={() => {
                        setMode(m.id);
                        setOpenPanel(null);
                      }}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Reasoning level */}
            <div className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={openPanel === "reasoning"}
                onClick={() => togglePanel("reasoning")}
                title={REASONING_OPTIONS.find((r) => r.id === reasoning)?.hint}
                className="mx-1 flex items-center gap-1 rounded-full bg-secondary px-3 py-1.5 text-sm text-secondary-foreground transition-colors hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ReasoningIcon size={14} />
                {REASONING_OPTIONS.find((r) => r.id === reasoning)?.label}
                <ChevronDown size={15} />
              </button>
              {openPanel === "reasoning" && (
                <div
                  role="listbox"
                  aria-label="Reasoning level"
                  className="absolute left-1/2 top-11 z-10 min-w-[240px] -translate-x-1/2 rounded-2xl bg-popover p-1.5 shadow-lg ring-1 ring-border"
                >
                  {REASONING_OPTIONS.map((r) => (
                    <MenuItem
                      key={r.id}
                      icon={REASONING_META[r.id]}
                      label={r.label}
                      hint={r.hint}
                      selected={r.id === reasoning}
                      onClick={() => {
                        setReasoning(r.id);
                        setOpenPanel(null);
                      }}
                    />
                  ))}
                </div>
              )}
            </div>

            {extraControls}

            {/* Palette */}
            <div className="relative">
              <button
                type="button"
                aria-label="Color"
                aria-expanded={openPanel === "color"}
                onClick={() => togglePanel("color")}
                className="flex h-9 w-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Palette size={18} />
              </button>
              {openPanel === "color" && (
                <div className="absolute right-0 top-11 z-10 flex gap-2 rounded-2xl bg-popover p-2.5 shadow-lg ring-1 ring-border">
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
                        accent === c
                          ? "ring-2 ring-foreground ring-offset-2 ring-offset-popover"
                          : "",
                      )}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Orb — opens the voice agent. */}
            {onOrbClick && (
              <button
                type="button"
                aria-label="Talk with the voice agent"
                title="Talk with the voice agent"
                onClick={onOrbClick}
                className="flex h-9 w-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Orbit size={18} />
              </button>
            )}

            {/* Mic — real speech recognition where supported. */}
            <button
              type="button"
              aria-label="Voice input"
              aria-pressed={listening}
              disabled={!speechSupported}
              title={
                speechSupported
                  ? listening
                    ? "Stop dictation"
                    : "Dictate your prompt"
                  : "Voice input is not supported in this browser"
              }
              onClick={toggleVoice}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                !speechSupported && "cursor-not-allowed opacity-40",
                listening
                  ? "prompt-bar-mic-recording bg-destructive/10 text-destructive"
                  : "text-foreground hover:bg-foreground/10",
              )}
            >
              <Mic size={18} />
            </button>

            {/* Send */}
            <button
              type="button"
              aria-label="Send"
              aria-disabled={!ready}
              onClick={handleSubmit}
              disabled={!ready}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                ready
                  ? "bg-foreground/15 text-foreground hover:bg-foreground/25"
                  : "cursor-not-allowed bg-foreground/5 text-foreground/30",
                sending && "animate-pulse",
              )}
            >
              <ArrowUp size={16} />
            </button>

            {maxLength !== undefined && (
              <span
                className={cn(
                  "ml-1 hidden text-[11px] tabular-nums sm:inline",
                  overLimit ? "text-destructive" : "text-muted-foreground",
                )}
              >
                {value.length}/{maxLength}
              </span>
            )}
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

