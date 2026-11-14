import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp, Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { useBuildPreferences, type BuildMode, type ReasoningLevel } from "@/hooks/use-build-preferences";
import { cn } from "@/lib/utils";
import { ReasoningSwitch } from "@/components/agent/ReasoningSwitch";
import { OWN_MODEL_OPTIONS, type OwnModelSelection } from "@/lib/own-model";
import { FABLE_OPTIONS, type FableSelection } from "@/lib/fable-models";
import { OS_KINDS, type OsKind } from "@/lib/os-mode";

// Rectangle-only prompt bar — one design everywhere a prompt is typed.
// A plain bordered rectangle: big textarea, footer row with the real controls
// (build type where the surface has one, build/plan, reasoning, credits,
// + menu, mic, send/stop). No pill, no rounded box, no glow, no accent
// picker, and no model picker — the backend auto-selects the model —
// EXCEPT the owner-only picker below: the owner's explicit order
// (2026-11-11) adds a model selector visible only to the owner, in the
// workspace agent bar only. The placeholder is always visible text,
// never blank.


/** What the user is building. Used by the dashboard's build-type control. */
export const BUILD_TYPE_OPTIONS: { id: string; short: string; label: string; hint: string }[] = [
  { id: "web", short: "Web", label: "Web application", hint: "Multi-screen product with navigation and real state" },
  { id: "mobile", short: "Mobile", label: "Mobile application", hint: "Phone-first, thumb-reachable, installable" },
  { id: "landing", short: "Landing", label: "Landing page", hint: "One page built to convert visitors" },
  { id: "os", short: "OS", label: "Operating system", hint: "A full working OS — Windows desktop or Android phone, with its own apps" },
];

export interface RectanglePromptBarProps {
  /** Prompt text. Controlled — the surface owns the state. */
  value: string;
  onChange: (value: string) => void;
  /** Called with the trimmed prompt when the user submits (Enter included). */
  onSubmit: (value: string) => void;
  /** True while the surface is working; disables submission. */
  sending?: boolean;
  /** Hard character cap (dashboard enforces 4000). */
  maxLength?: number;
  placeholder?: string;
  /** Extra footer controls (e.g. CreditPill in the workspace). */
  footerExtra?: ReactNode;
  /** The + menu (ComposerPlusMenu in the workspace) — omitted where attach isn't real. */
  plusMenu?: ReactNode;
  /** Build mode override (the workspace owns this state). */
  mode?: BuildMode;
  onModeChange?: (mode: BuildMode) => void;
  /**
   * Key handler the caller owns — the dashboard bars pass their slash-menu
   * handler here (Escape / arrows / Enter while the slash menu is open).
   * Called first; returning true means the key was handled and the bar
   * must not submit. Previously the dashboard bars passed this prop but it
   * was undeclared and silently ignored, so slash-menu keyboard nav was
   * dead in the dashboard bars.
   */
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => boolean | void;
  /**
   * Hides the Build / Plan switch entirely — the dashboard Superagent bar
   * is a pure chat bar (no Plan mode there). Off by default, so the Code /
   * Build bar and the workspace agent bar keep the switch exactly as before.
   */
  hideModeSwitch?: boolean;
  /** Reasoning level override (the workspace owns this state). */
  reasoning?: ReasoningLevel;
  onReasoningChange?: (level: ReasoningLevel) => void;
  /** Optional external textarea ref (the dashboard focuses it after renders). */
  externalTextareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  /** Build type (dashboard only) — renders the segmented control in the footer. */
  buildType?: string;
  onBuildTypeChange?: (id: string) => void;
  /** The build-type options. Defaults to BUILD_TYPE_OPTIONS. */
  buildTypeOptions?: { id: string; short: string; label: string; hint: string }[];
  /**
   * OS kind (dashboard only, OS builds) — renders the Windows/Android
   * switch next to the build-type control, only while buildType is "os".
   * The caller owns the state; the prompt can still override it by
   * naming a kind (see os-mode detectOsKind).
   */
  osKind?: OsKind;
  onOsKindChange?: (kind: OsKind) => void;
  /** True while a run streams — the send button becomes a stop button. */
  busy?: boolean;
  onStop?: () => void;
  /** Header content rendered above the textarea (queued prompt, attachments, URL chips). */
  headerContent?: ReactNode;
  /** URL highlight overlay under the textarea (workspace). */
  urlHighlight?: ReactNode;
  /** Tab-accept: when the box is empty, Tab fills this suggestion. */
  tabAcceptText?: string | null;
  onTabAccept?: () => void;
  /** Placeholder shown while a run streams (workspace: "Anything else while you wait?"). */
  busyPlaceholder?: string;
  /**
   * Owner-only model picker (workspace agent only, never the public home
   * bar). Rendered only when true AND onModelChange is set; the caller
   * gates it on the signed-in identity being the owner. Off by default,
   * so every other surface sees zero change.
   */
  showModelPicker?: boolean;
  /** The picked model; "auto" is today's behaviour (backend auto-selects). */
  model?: OwnModelSelection;
  onModelChange?: (model: OwnModelSelection) => void;
  /**
   * Ultra-only Fable picker (workspace agent + dashboard chat, never the
   * public home bar). Rendered only when true AND onFableModelChange is
   * set; the caller gates it on the signed-in user having Ultra access
   * (Premium plan) and on the Coarena key being configured. Off by
   * default, so every other surface sees zero change. When both pickers
   * are visible, the owner pick wins server-side.
   */
  showFablePicker?: boolean;
  /** The picked Fable model; "auto" is today's behaviour (backend auto-selects). */
  fableModel?: FableSelection;
  onFableModelChange?: (model: FableSelection) => void;
  /** True while the user's $2 monthly Fable limit is reached (or the shared daily allowance is used up) — the select renders disabled. */
  fableDisabled?: boolean;
  /** Plain note shown next to the select when it is disabled, else null. */
  fableNote?: string | null;
  /**
   * Opens the reasoning menu upward — set by bottom-docked bars (the
   * workspace agent), where a downward menu would fall below the viewport
   * edge. Default false: home and dashboard bars open downward as before.
   */
  dropUp?: boolean;
  className?: string;
}

export function RectanglePromptBar({
  value,
  onChange,
  onSubmit,
  sending = false,
  maxLength,
  placeholder = "What would you like to change or create?",
  footerExtra,
  plusMenu,
  mode: modeOverride,
  onModeChange,
  hideModeSwitch = false,
  onKeyDown,
  reasoning: reasoningOverride,
  onReasoningChange,
  externalTextareaRef,
  buildType,
  onBuildTypeChange,
  buildTypeOptions = BUILD_TYPE_OPTIONS,
  osKind = "windows",
  onOsKindChange,
  busy = false,
  onStop,
  headerContent,
  urlHighlight,
  tabAcceptText,
  onTabAccept,
  busyPlaceholder,
  showModelPicker = false,
  model = "auto",
  onModelChange,
  showFablePicker = false,
  fableModel = "auto",
  onFableModelChange,
  fableDisabled = false,
  fableNote = null,
  dropUp = false,
  className,
}: RectanglePromptBarProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const prefs = useBuildPreferences();
  const mode: BuildMode = modeOverride ?? prefs.mode;
  const setMode: (m: BuildMode) => void = onModeChange ?? prefs.setMode;
  const reasoning: ReasoningLevel = reasoningOverride ?? prefs.reasoning;
  const setReasoning: (r: ReasoningLevel) => void = onReasoningChange ?? prefs.setReasoning;

  const trimmed = value.trim();
  const overLimit = maxLength !== undefined && value.length > maxLength;
  // Enter still queues while a run streams (the workspace queues mid-run
  // prompts); only the button turns into Stop while busy.
  const canSend = trimmed.length > 0 && !sending && !overLimit;
  const streaming = busy && !!onStop;
  const shownPlaceholder = busy && busyPlaceholder ? busyPlaceholder : placeholder;

  const update = useCallback(
    (next: string) => {
      onChange(maxLength !== undefined ? next.slice(0, maxLength) : next);
    },
    [onChange, maxLength],
  );

  const handleSubmit = () => {
    if (!canSend) return;
    onSubmit(trimmed);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Caller-owned keys first (slash menu): a handled key never submits.
    if (onKeyDown?.(event)) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
      return;
    }
    if (
      event.key === "Tab" &&
      !event.shiftKey &&
      !busy &&
      !value.trim() &&
      tabAcceptText &&
      onTabAccept
    ) {
      event.preventDefault();
      onTabAccept();
    }
  };

  /* Auto-grow between ~4 and ~12 lines. */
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
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 96), 300)}px`;
  }, []);
  useEffect(grow, [value, grow]);

  /* Dictation — real speech recognition where the browser supports it.
     The button is hidden entirely when it is not supported.
     Failures are shown as a toast naming the cause: the old code swallowed
     every error silently, so a blocked mic looked like a dead button. */
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const wantListeningRef = useRef(false);
  const dictationErrorRef = useRef(false);
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);
  const recognitionRef = useRef<{
    stop: () => void;
    start: () => void;
    onresult:
      | ((event: {
          resultIndex: number;
          results: ArrayLike<{ isFinal: boolean } & ArrayLike<{ transcript: string }>>;
        }) => void)
      | null;
    onend: (() => void) | null;
    onerror: ((event: { error: string }) => void) | null;
    lang: string;
    interimResults: boolean;
    continuous: boolean;
  } | null>(null);
  const speechSupported =
    typeof window !== "undefined" &&
    ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);

  const toggleDictation = useCallback(async () => {
    if (!speechSupported) return;
    if (listening) {
      wantListeningRef.current = false;
      recognitionRef.current?.stop();
      return;
    }
    // Pre-flight: ask for the mic first. On Android Chrome a denied or
    // blocked mic makes recognition fail instantly with "not-allowed" on
    // every tap — surfacing it here names the real cause instead of
    // leaving the user staring at a button that does nothing.
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch {
        toast.error(
          "Microphone is blocked — allow it in Chrome → ⋮ → Settings → Site settings → Microphone, then tap the mic again.",
        );
        return;
      }
    }
    const SpeechRecognitionCtor =
      (window as unknown as Record<string, unknown>).SpeechRecognition ??
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (typeof SpeechRecognitionCtor !== "function") return;
    const rec = new (SpeechRecognitionCtor as new () => {
      stop: () => void;
      start: () => void;
      onresult:
        | ((event: {
            resultIndex: number;
            results: ArrayLike<{ isFinal: boolean } & ArrayLike<{ transcript: string }>>;
          }) => void)
        | null;
      onend: (() => void) | null;
      onerror: ((event: { error: string }) => void) | null;
      lang: string;
      interimResults: boolean;
      continuous: boolean;
    })();
    // en-IN: he dictates in Hindi/Hinglish; en-US mishears it. Continuous
    // + interim results: one tap keeps listening across pauses, with live
    // text while he speaks instead of one short utterance that cuts off.
    rec.lang = "en-IN";
    rec.interimResults = true;
    rec.continuous = true;
    rec.onresult = (event) => {
      // resultIndex marks the new results — without it, continuous mode
      // re-appends every earlier final result on each event.
      const fresh = Array.from(event.results).slice(event.resultIndex);
      let finalText = "";
      let interimText = "";
      for (const result of fresh) {
        const text = result[0]?.transcript ?? "";
        if (result.isFinal) finalText += `${text} `;
        else interimText += `${text} `;
      }
      if (finalText.trim()) {
        setInterim("");
        const current = valueRef.current;
        update(current ? `${current.trimEnd()} ${finalText.trim()}` : finalText.trim());
      }
      setInterim(interimText.trim());
    };
    rec.onend = () => {
      setListening(false);
      setInterim("");
      // Keep listening across pauses/network hiccups until the user taps
      // stop — but never restart after an error, or a blocked mic would
      // spin forever.
      if (wantListeningRef.current && !dictationErrorRef.current) {
        try {
          rec.start();
          setListening(true);
        } catch {
          wantListeningRef.current = false;
        }
      }
    };
    rec.onerror = (event) => {
      dictationErrorRef.current = true;
      wantListeningRef.current = false;
      setListening(false);
      setInterim("");
      if (event.error === "not-allowed") {
        toast.error(
          "Microphone is blocked — allow it in Chrome → ⋮ → Settings → Site settings → Microphone, then tap the mic again.",
        );
      } else if (event.error === "network") {
        toast.error("Speech service unreachable — check your connection and tap the mic again.");
      } else if (event.error === "no-speech") {
        toast.error("Didn't catch that — tap the mic and speak again.");
      } else if (event.error === "aborted") {
        // User tapped stop; not an error.
      } else {
        toast.error("Dictation failed — tap the mic and try again.");
      }
    };
    recognitionRef.current = rec;
    dictationErrorRef.current = false;
    wantListeningRef.current = true;
    try {
      rec.start();
      setListening(true);
    } catch {
      wantListeningRef.current = false;
      setListening(false);
    }
  }, [listening, speechSupported, update]);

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

  return (
    <div className={cn("relative w-full", className)}>
      {/* The box: a flat rectangle. Focus is a plain border change, never a glow. */}
      <div className="relative border border-border bg-card text-card-foreground transition-colors focus-within:border-foreground/40">
        {headerContent && (
          <div className="border-b border-border/60 px-3 pt-2">{headerContent}</div>
        )}

        <div className="relative">
          {urlHighlight}
          <label htmlFor="rectangle-prompt-bar-input" className="sr-only">
            {shownPlaceholder}
          </label>
          <textarea
            id="rectangle-prompt-bar-input"
            ref={setRef}
            value={value}
            onChange={(event) => update(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={shownPlaceholder}
            rows={1}
            aria-label={shownPlaceholder}
            aria-invalid={overLimit}
            className="relative z-10 max-h-[300px] min-h-[96px] w-full resize-none bg-transparent px-3 py-2 text-sm leading-6 text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
        </div>

        {/* Live dictation feedback: what the mic hears right now. */}
        {listening && (
          <div aria-live="polite" className="px-3 pb-1 text-[12px] text-muted-foreground">
            {interim ? <span className="italic">{interim}…</span> : "Listening…"}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 px-3 py-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {/* Build type (dashboard only) — rectangular segmented control. */}
            {onBuildTypeChange && (
              <div
                role="radiogroup"
                aria-label="What are you building?"
                className="flex h-8 shrink-0 items-center border border-border/70 bg-muted/60 p-0.5"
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
                      aria-label={t.label}
                      onClick={() => onBuildTypeChange(t.id)}
                      className={cn(
                        "h-7 px-2.5 text-[12.5px] font-medium transition-colors",
                        active
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t.short}
                    </button>
                  );
                })}
              </div>
            )}

            {/* OS kind (dashboard only) — Windows / Android switch, shown
                only while the OS build type is selected. Same segmented
                style as the build-type control. */}
            {onBuildTypeChange && buildType === "os" && onOsKindChange && (
              <div
                role="radiogroup"
                aria-label="Which operating system?"
                className="flex h-8 shrink-0 items-center border border-border/70 bg-muted/60 p-0.5"
              >
                {OS_KINDS.map((k) => {
                  const active = osKind === k.id;
                  return (
                    <button
                      key={k.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      title={k.hint}
                      aria-label={k.label}
                      onClick={() => onOsKindChange(k.id)}
                      className={cn(
                        "h-7 px-2.5 text-[12.5px] font-medium transition-colors",
                        active
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {k.short}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Build / Plan — hidden on pure chat bars (Superagent). */}
            {!hideModeSwitch && (
              <div className="flex h-8 shrink-0 items-center border border-border/70 bg-muted/60 p-0.5">
                {(["build", "plan"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    aria-pressed={mode === m}
                    title={
                      m === "plan"
                        ? "Plan mode: research and return recommendations without changing files"
                        : "Build mode: build straight away"
                    }
                    className={cn(
                      "h-7 px-2.5 text-[13px] font-medium capitalize transition-colors",
                      mode === m
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}

            {/* Owner-only model picker — a plain monochrome select, same
                tokens as the Build/Plan control. Only the workspace agent
                passes showModelPicker, and only for the owner. */}
            {showModelPicker && onModelChange && (
              <label
                className="flex h-8 shrink-0 items-center gap-1 border border-border/70 bg-muted/60 px-2"
                title="Owner only — pick which model answers"
              >
                <span className="text-[11px] font-medium text-muted-foreground">Model</span>
                <select
                  aria-label="Model"
                  value={model}
                  onChange={(event) =>
                    onModelChange(event.target.value as OwnModelSelection)
                  }
                  className="h-7 max-w-56 bg-transparent text-[12.5px] font-medium text-foreground focus:outline-none"
                >
                  {OWN_MODEL_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Ultra-only Fable picker — a plain monochrome select, same
                tokens as the Build/Plan control. Only the workspace agent
                and dashboard chat pass showFablePicker, and only for Ultra
                users (Premium) while the Coarena key is configured. "Auto"
                is the normal agent; a Fable pick routes that run through
                Coarena (Fable 5 / 5.1 / 5.2, $2/month per Ultra user). */}
            {showFablePicker && onFableModelChange && (
              <label
                className="flex h-8 shrink-0 items-center gap-1 border border-border/70 bg-muted/60 px-2"
                title="Ultra only — pick a Fable model, or Auto for the normal agent"
              >
                <span className="text-[11px] font-medium text-muted-foreground">Fable</span>
                <select
                  aria-label="Fable model"
                  value={fableModel}
                  disabled={fableDisabled}
                  onChange={(event) =>
                    onFableModelChange(event.target.value as FableSelection)
                  }
                  className="h-7 max-w-56 bg-transparent text-[12.5px] font-medium text-foreground focus:outline-none disabled:cursor-not-allowed disabled:text-foreground/40"
                >
                  {FABLE_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
                {fableNote && (
                  <span
                    className="max-w-56 truncate text-[11px] text-muted-foreground"
                    title={fableNote}
                  >
                    {fableNote}
                  </span>
                )}
              </label>
            )}

            <ReasoningSwitch value={reasoning} onChange={setReasoning} dropUp={dropUp} />
            {footerExtra}
            {plusMenu}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* Dictation */}
            {speechSupported && (
              <button
                type="button"
                aria-label={listening ? "Stop dictation" : "Dictate"}
                aria-pressed={listening}
                title={listening ? "Listening… tap to stop" : "Dictate"}
                onClick={toggleDictation}
                className={cn(
                  "flex h-10 w-10 items-center justify-center transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  listening ? "bg-foreground/10 text-foreground prompt-bar-mic-recording" : "text-foreground",
                )}
              >
                <Mic size={18} />
              </button>
            )}

            {/* Send — a square stop button while a run streams. */}
            {streaming ? (
              <button
                type="button"
                aria-label="Stop"
                title="Stop"
                onClick={onStop}
                className="flex h-10 w-10 items-center justify-center bg-foreground text-background transition-colors hover:bg-foreground/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Square size={16} fill="currentColor" />
              </button>
            ) : (
              <button
                type="button"
                aria-label="Send"
                aria-disabled={!canSend}
                onClick={handleSubmit}
                disabled={!canSend}
                className={cn(
                  "flex h-10 items-center justify-center px-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  canSend
                    ? "bg-foreground text-background hover:bg-foreground/85"
                    : "cursor-not-allowed bg-foreground/10 text-foreground/30",
                  sending && "animate-pulse",
                )}
              >
                <ArrowUp size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
