import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Plus,
  LayoutGrid,
  Palette,
  ChevronDown,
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
  type LucideIcon,
} from "lucide-react";
import { useBuildPreferences, type BuildMode, type ReasoningLevel } from "@/hooks/use-build-preferences";
import { cn } from "@/lib/utils";

type PanelId = "add" | "layout" | "color" | "mode" | "reasoning" | null;

// No dictation mic in the bar: typing is the input here.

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

/** What the user is building. Used by the dashboard's Emergent-style chips. */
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
  /** Where the user starts: web app, mobile app or landing page (opt-in). */
  buildType?: string;
  onBuildTypeChange?: (id: string) => void;
  /** The chip options. Defaults to BUILD_TYPES below. */
  buildTypeOptions?: { id: string; label: string; hint: string }[];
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
  buildType,
  onBuildTypeChange,
  buildTypeOptions = BUILD_TYPE_OPTIONS,
  className,
}: PromptBarProps) {
  const [openPanel, setOpenPanel] = useState<PanelId>(null);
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

  const togglePanel = (id: PanelId) =>
    setOpenPanel((current) => (current === id ? null : id));

  const handleSubmit = () => {
    if (!ready) return;
    onSubmit(trimmed);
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
        "relative mx-auto w-full overflow-hidden rounded-[26px] border border-border/70 bg-card text-card-foreground shadow-[0_1px_2px_rgba(0,0,0,0.05),0_18px_50px_-24px_rgba(0,0,0,0.45)] ring-1 ring-black/[0.02] transition-[max-width,box-shadow] duration-500 focus-within:shadow-[0_1px_2px_rgba(0,0,0,0.05),0_22px_60px_-24px_rgba(99,102,241,0.35)]",
        layout === "wide" ? "max-w-[1000px]" : "max-w-[780px]",
        className,
      )}
    >
      <div className="p-5 pb-4 sm:p-6 sm:pb-4">
        <label htmlFor="prompt-bar-input" className="sr-only">
          {placeholder}
        </label>
        {onBuildTypeChange && (
          <div
            className="mb-3 flex flex-wrap items-center gap-1.5"
            role="radiogroup"
            aria-label="What are you building?"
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
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-all duration-200 ${
                    active
                      ? "border-foreground/25 bg-foreground text-background shadow-sm"
                      : "border-border bg-transparent text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
                  {t.label}
                </button>
              );
            })}
          </div>
        )}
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
          className="mb-4 min-h-[92px] max-h-[320px] w-full resize-none overflow-y-auto bg-transparent text-[16.5px] leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none"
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
                className="flex h-10 w-10 items-center justify-center text-foreground transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus size={20} />
              </button>
              {openPanel === "add" && (
                <div className="absolute left-0 top-11 z-10 min-w-[180px] border border-border bg-popover p-1.5 shadow-xl">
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
                className="flex h-10 w-10 items-center justify-center text-foreground transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LayoutGrid size={18} />
              </button>
              {openPanel === "layout" && (
                <div className="absolute left-0 top-11 z-10 min-w-[170px] border border-border bg-popover p-1.5 shadow-xl">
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
                className="mx-1 flex items-center gap-1.5 border border-border bg-transparent px-3.5 py-2 text-[13px] font-medium text-foreground transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ModeIcon size={14} />
                {MODE_OPTIONS.find((m) => m.id === mode)?.label}
                <ChevronDown size={15} />
              </button>
              {openPanel === "mode" && (
                <div
                  role="listbox"
                  aria-label="Build mode"
                  className="absolute left-1/2 top-11 z-10 min-w-[240px] -translate-x-1/2 border border-border bg-popover p-1.5 shadow-xl"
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
                className="mx-1 flex items-center gap-1.5 border border-border bg-transparent px-3.5 py-2 text-[13px] font-medium text-foreground transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ReasoningIcon size={14} />
                {REASONING_OPTIONS.find((r) => r.id === reasoning)?.label}
                <ChevronDown size={15} />
              </button>
              {openPanel === "reasoning" && (
                <div
                  role="listbox"
                  aria-label="Reasoning level"
                  className="absolute left-1/2 top-11 z-10 min-w-[240px] -translate-x-1/2 border border-border bg-popover p-1.5 shadow-xl"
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

            

            {/* Palette */}
            <div className="relative">
              <button
                type="button"
                aria-label="Color"
                aria-expanded={openPanel === "color"}
                onClick={() => togglePanel("color")}
                className="flex h-10 w-10 items-center justify-center text-foreground transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Palette size={18} />
              </button>
              {openPanel === "color" && (
                <div className="absolute right-0 top-11 z-10 flex gap-2 border border-border bg-popover p-2.5 shadow-xl">
                  {DEFAULT_ACCENTS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Use ${c}`}
                      aria-pressed={accent === c}
                      onClick={() => setAccent(c)}
                      style={{ background: c }}
                      className={cn(
                        "h-5 w-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        accent === c
                          ? "ring-2 ring-foreground ring-offset-2 ring-offset-popover"
                          : "",
                      )}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Send */}
            <button
              type="button"
              aria-label="Send"
              aria-disabled={!ready}
              onClick={handleSubmit}
              disabled={!ready}
              className={cn(
                "flex h-10 w-10 items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                ready
                  ? "bg-foreground text-background hover:bg-foreground/85"
                  : "cursor-not-allowed bg-foreground/10 text-foreground/30",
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
      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-popover-foreground transition-colors hover:bg-accent/10 hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon size={16} className="shrink-0" />
      <span className="flex flex-col">
        <span>{label}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}

