import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Mic, Volume2, VolumeX, X } from "lucide-react";
import { voiceAgentTurn } from "@/lib/voice-agent.functions";
import type { GeometricOrbConfig } from "./GeometricOrb";

// The 3D orb (three.js) is heavy — load it only when the voice agent opens.
const GeometricOrb = lazy(() => import("./GeometricOrb"));

export type VoiceStep = { label: string; state: "done" | "active" | "pending" };

type Phase =
  | "starting"
  | "listening"
  | "thinking"
  | "speaking"
  | "building"
  | "needs-tap"
  | "unsupported";

type Turn = { role: "user" | "agent"; text: string };

/* Minimal Web Speech typing (mirrors the prompt bar's). */
type RecognitionResultLike = {
  isFinal: boolean;
  0: { transcript: string };
};
type RecognitionEventLike = {
  resultIndex: number;
  results: { length: number; [i: number]: RecognitionResultLike };
};
type RecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: RecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getRecognitionCtor(): (new () => RecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => RecognitionLike;
    webkitSpeechRecognition?: new () => RecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ORB_BY_PHASE: Record<string, GeometricOrbConfig> = {
  starting: { color: "#eeeeee", speed: 20 },
  listening: { color: "#4fd1a5", speed: 7, squiggleAmount: 0.07, squiggleSpeed: 3.5 },
  thinking: { color: "#5c8dff", speed: 5, squiggleAmount: 0.05 },
  speaking: { color: "#eeeeee", speed: 10, squiggleAmount: 0.1, squiggleSpeed: 4 },
  building: { color: "#ffb86b", speed: 12, squiggleAmount: 0.06 },
  "needs-tap": { color: "#eeeeee", speed: 20 },
  unsupported: { color: "#eeeeee", speed: 20 },
};

const PHASE_LABEL: Record<Phase, string> = {
  starting: "Waking up…",
  listening: "Listening — speak now",
  thinking: "Thinking…",
  speaking: "Speaking…",
  building: "Building your project…",
  "needs-tap": "Tap the mic and speak",
  unsupported: "Voice is not supported in this browser",
};

export function VoiceOrb({
  open,
  onClose,
  onBuild,
  projectId,
  contextLabel,
  steps = [],
  busy = false,
}: {
  open: boolean;
  onClose: () => void;
  /** Dispatch a build/change instruction into the real build agent. */
  onBuild: (prompt: string) => void;
  /** When set, the agent answers about this open project too. */
  projectId?: string;
  contextLabel?: string;
  /** Live build steps shown in the glass panel while a run works. */
  steps?: VoiceStep[];
  /** True while the build agent is running. */
  busy?: boolean;
}) {
  const turn = useServerFn(voiceAgentTurn);
  const [phase, setPhase] = useState<Phase>("starting");
  const [heard, setHeard] = useState("");
  const [interim, setInterim] = useState("");
  const [say, setSay] = useState("");
  const [history, setHistory] = useState<Turn[]>([]);
  const [muted, setMuted] = useState(false);
  const [dispatched, setDispatched] = useState(false);

  const recRef = useRef<RecognitionLike | null>(null);
  const sessionRef = useRef(0);
  const phaseRef = useRef<Phase>("starting");
  const mutedRef = useRef(false);
  const busyRef = useRef(false);
  const dispatchedRef = useRef(false);
  const wasBusyRef = useRef(false);
  const historyRef = useRef<Turn[]>([]);

  phaseRef.current = phase;
  mutedRef.current = muted;
  busyRef.current = busy;
  dispatchedRef.current = dispatched;
  historyRef.current = history;

  const setPhaseBoth = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);

  const stopListening = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      /* already stopped */
    }
    recRef.current = null;
  }, []);

  const speak = useCallback(
    (text: string, session: number, after?: () => void) => {
      if (mutedRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) {
        after?.();
        return;
      }
      setPhaseBoth("speaking");
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.02;
      const voices = window.speechSynthesis.getVoices();
      const voice =
        voices.find((v) => v.lang?.toLowerCase().startsWith("en") && /female|samantha|zira/i.test(v.name)) ??
        voices.find((v) => v.lang?.toLowerCase().startsWith("en"));
      if (voice) utterance.voice = voice;
      utterance.onend = () => {
        if (sessionRef.current !== session) return;
        after?.();
      };
      utterance.onerror = () => {
        if (sessionRef.current !== session) return;
        after?.();
      };
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    },
    [setPhaseBoth],
  );

  const startListening = useCallback(() => {
    const session = sessionRef.current;
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setPhaseBoth("unsupported");
      return;
    }
    stopListening();
    const rec = new Ctor();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = typeof navigator !== "undefined" ? navigator.language || "en-US" : "en-US";
    rec.onresult = (e) => {
      if (sessionRef.current !== session) return;
      let finalText = "";
      let interimText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (!r) continue;
        if (r.isFinal) finalText += r[0].transcript;
        else interimText += r[0].transcript;
      }
      if (interimText) setInterim(interimText);
      if (finalText.trim()) {
        setInterim("");
        void submitRef.current(finalText.trim());
      }
    };
    rec.onerror = (e) => {
      if (sessionRef.current !== session) return;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setPhaseBoth("needs-tap");
      }
    };
    rec.onend = () => {
      if (sessionRef.current !== session) return;
      // Recognition stopped on its own (silence) — resume while we are
      // supposed to be listening, unless a reply/build took over.
      if (phaseRef.current === "listening" && !busyRef.current) {
        try {
          rec.start();
        } catch {
          /* restart race — the next user tap recovers */
        }
      }
    };
    recRef.current = rec;
    setPhaseBoth("listening");
    try {
      rec.start();
    } catch {
      setPhaseBoth("needs-tap");
    }
  }, [setPhaseBoth, stopListening]);

  const submitTurn = useCallback(
    async (transcript: string) => {
      const session = sessionRef.current;
      stopListening();
      setHeard(transcript === "(session started)" ? "" : transcript);
      setPhaseBoth("thinking");
      let reply: { say: string; action: { type: "build"; prompt: string } | null };
      try {
        reply = await turn({
          data: {
            transcript,
            history: historyRef.current.slice(-8),
            projectId: projectId ?? null,
          },
        });
      } catch {
        reply = { say: "I could not think just then. Please say that once more.", action: null };
      }
      if (sessionRef.current !== session) return;
      const nextHistory: Turn[] = [
        ...historyRef.current,
        ...(transcript === "(session started)"
          ? []
          : [{ role: "user" as const, text: transcript }]),
        { role: "agent" as const, text: reply.say },
      ].slice(-10);
      setHistory(nextHistory);
      setSay(reply.say);
      if (reply.action?.type === "build") {
        setDispatched(true);
        onBuild(reply.action.prompt);
        speak(reply.say, session, () => {
          if (sessionRef.current !== session) return;
          setPhaseBoth(busyRef.current ? "building" : "listening");
          if (!busyRef.current) startListening();
        });
        return;
      }
      speak(reply.say, session, () => {
        if (sessionRef.current !== session) return;
        setPhaseBoth("listening");
        startListening();
      });
    },
    [onBuild, projectId, setPhaseBoth, speak, startListening, stopListening, turn],
  );
  const submitRef = useRef(submitTurn);
  submitRef.current = submitTurn;

  /* Session lifecycle: greet with real context on open; clean up on close. */
  useEffect(() => {
    if (!open) return;
    sessionRef.current += 1;
    const session = sessionRef.current;
    setHistory([]);
    setHeard("");
    setInterim("");
    setSay("");
    setDispatched(false);
    setPhaseBoth("starting");
    void submitTurn("(session started)");
    return () => {
      sessionRef.current = session + 1;
      stopListening();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open ]);

  /* While a dispatched build runs, show the building phase; when it
     settles, announce completion and resume listening. */
  useEffect(() => {
    if (!open) return;
    if (busy) {
      wasBusyRef.current = true;
      if (dispatchedRef.current && phaseRef.current !== "speaking" && phaseRef.current !== "thinking") {
        setPhaseBoth("building");
      }
    } else if (wasBusyRef.current && dispatchedRef.current) {
      wasBusyRef.current = false;
      const session = sessionRef.current;
      const line = "Done — your site is ready. Tell me what to change, or what to build next.";
      setSay(line);
      speak(line, session, () => {
        if (sessionRef.current !== session) return;
        setPhaseBoth("listening");
        startListening();
      });
    }
  }, [busy, open, setPhaseBoth, speak, startListening]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const orbConfig = ORB_BY_PHASE[phase] ?? ORB_BY_PHASE.starting;

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-black">
      {/* Close */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close voice agent"
        className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white backdrop-blur-md transition-colors hover:bg-white/15"
      >
        <X size={18} />
      </button>
      {contextLabel && (
        <div className="absolute left-5 top-5 z-10 text-[11px] font-medium uppercase tracking-[0.18em] text-white/50">
          {contextLabel}
        </div>
      )}

      {/* Orb */}
      <div className="relative min-h-0 flex-1">
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center">
              <div className="h-40 w-40 animate-pulse rounded-full border border-white/25" />
            </div>
          }
        >
          <GeometricOrb config={{ ...orbConfig, enableZoom: false }} />
        </Suspense>
      </div>

      {/* Glass panel — transcript, reply and live build steps */}
      <div className="pointer-events-none flex justify-center px-3 pb-5">
        <div className="pointer-events-auto w-[min(700px,94vw)] rounded-[28px] border border-white/12 bg-black/55 p-4 shadow-[0_18px_50px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[13px] font-medium text-white">
              <span
                className={`h-2 w-2 rounded-full ${
                  phase === "listening"
                    ? "animate-pulse bg-emerald-400"
                    : phase === "building"
                      ? "animate-pulse bg-amber-400"
                      : phase === "thinking"
                        ? "animate-pulse bg-sky-400"
                        : "bg-white/40"
                }`}
              />
              {PHASE_LABEL[phase]}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (muted) {
                    setMuted(false);
                  } else {
                    setMuted(true);
                    window.speechSynthesis?.cancel();
                  }
                }}
                aria-label={muted ? "Unmute voice replies" : "Mute voice replies"}
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              >
                {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (phase === "listening") {
                    stopListening();
                    setPhaseBoth("needs-tap");
                  } else {
                    startListening();
                  }
                }}
                aria-label={phase === "listening" ? "Stop listening" : "Start listening"}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                  phase === "listening"
                    ? "bg-emerald-400/20 text-emerald-300"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                <Mic size={17} />
              </button>
            </div>
          </div>

          {(heard || interim) && (
            <p className="mt-2.5 text-[13px] leading-5 text-white/55">
              You: {heard}
              {interim && <span className="text-white/40"> {interim}</span>}
            </p>
          )}
          {say && (
            <p className="mt-1.5 max-h-24 overflow-y-auto text-[14px] leading-6 text-white/90">
              {say}
            </p>
          )}

          {steps.length > 0 && (
            <div className="mt-3 max-h-44 space-y-1.5 overflow-y-auto border-t border-white/10 pt-3">
              {steps.map((s, i) => (
                <div key={`${s.label}-${i}`} className="flex items-center gap-2.5 text-[13px]">
                  {s.state === "done" ? (
                    <Check size={14} className="shrink-0 text-emerald-400" />
                  ) : s.state === "active" ? (
                    <Loader2 size={14} className="shrink-0 animate-spin text-amber-300" />
                  ) : (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/30" />
                  )}
                  <span className={s.state === "pending" ? "text-white/45" : "text-white/85"}>
                    {s.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default VoiceOrb;
