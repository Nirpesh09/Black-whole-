import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMotionValue } from "motion/react";
import { Check, Loader2, SendHorizontal, Volume2, VolumeX, X } from "lucide-react";
import { VoiceOrb as VoiceOrbVisual } from "@/components/ui/voice-orb";
import { voiceAgentTurn, type VoiceAction } from "@/lib/voice-agent.functions";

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

const PHASE_LABEL: Record<Phase, string> = {
  starting: "Waking up…",
  listening: "Listening — Hindi or English",
  thinking: "Thinking…",
  speaking: "Speaking…",
  building: "Building your project…",
  "needs-tap": "Microphone is off — you can type below",
  unsupported: "Voice is not supported in this browser — type below",
};

type VoiceGender = "female" | "male";

function storedVoiceGender(): VoiceGender {
  try {
    return localStorage.getItem("bw.orb.voice") === "male" ? "male" : "female";
  } catch {
    return "female";
  }
}

/** Pick a TTS voice for the gender, preferring Hindi / Indian English. */
function pickTtsVoice(gender: VoiceGender): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const femaleName =
    /female|samantha|zira|veena|lekha|heera|priya|aditi|raveena|kajal|zira|microsoft neha/i;
  const maleName = /male|david|daniel|rishi|arjun|microsoft ravi|hemant/i;
  const genderOk = (v: SpeechSynthesisVoice) =>
    gender === "female" ? !maleName.test(v.name) : maleName.test(v.name) || !femaleName.test(v.name);
  const byLang = (prefix: string) => voices.filter((v) => v.lang?.toLowerCase().startsWith(prefix));
  for (const pool of [byLang("hi"), byLang("en-in"), byLang("en")]) {
    const hit = pool.find((v) => genderOk(v)) ?? pool[0];
    if (hit) return hit;
  }
  return voices.find((v) => genderOk(v)) ?? voices[0] ?? null;
}

/* The browser's microphone pop-up is the FIRST thing a user meets: the
   moment the app loads, ask for the microphone once. After the user
   allows it, the agent simply listens — nobody taps anything to enable
   listening. The probe stream is stopped immediately; it only secures
   the permission grant. If the user denies it, the typed box still
   works and nothing asks again. */
let micPrimed = false;
function primeMicrophone() {
  if (micPrimed) return;
  micPrimed = true;
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return;
  const ask = () => {
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((s) => s.getTracks().forEach((t) => t.stop()))
      .catch(() => {
        /* denied or dismissed — typing still works */
      });
  };
  if (navigator.permissions?.query) {
    navigator.permissions
      .query({ name: "microphone" as PermissionName })
      .then((st) => {
        if (st.state === "prompt") ask();
      })
      .catch(ask);
  } else {
    ask();
  }
}

export function VoiceOrb({
  open,
  onClose,
  onAction,
  projectId,
  contextLabel,
  steps = [],
  busy = false,
  runError,
}: {
  open: boolean;
  onClose: () => void;
  /** Dispatch a voice-decided action (build / edit / open) into the app.
      Execution always runs through the normal, credit-checked agent
      pipeline — the orb itself never bypasses the user's plan. */
  onAction: (action: NonNullable<VoiceAction>) => void;
  /** When set, the agent answers about this open project too. */
  projectId?: string;
  contextLabel?: string;
  /** Live build steps shown in the glass panel while a run works. */
  steps?: VoiceStep[];
  /** True while the build agent is running. */
  busy?: boolean;
  /** Latest run error message, so the completion speech stays honest. */
  runError?: string | null;
}) {
  const turn = useServerFn(voiceAgentTurn);
  // Ask for the microphone up front, on page load (see primeMicrophone).
  useEffect(() => {
    primeMicrophone();
  }, []);
  const [phase, setPhase] = useState<Phase>("starting");
  const [heard, setHeard] = useState("");
  const [interim, setInterim] = useState("");
  const [say, setSay] = useState("");
  const [history, setHistory] = useState<Turn[]>([]);
  const [muted, setMuted] = useState(false);
  const [voiceGender, setVoiceGender] = useState<VoiceGender>(() => storedVoiceGender());
  const [dispatchedKind, setDispatchedKind] = useState<"build" | "edit" | null>(null);
  const [typed, setTyped] = useState("");

  const recRef = useRef<RecognitionLike | null>(null);
  const sessionRef = useRef(0);
  const phaseRef = useRef<Phase>("starting");
  const mutedRef = useRef(false);
  const busyRef = useRef(false);
  const dispatchedKindRef = useRef<"build" | "edit" | null>(null);
  const runErrorRef = useRef<string | null>(null);
  const voiceGenderRef = useRef<VoiceGender>(voiceGender);
  const wasBusyRef = useRef(false);
  const historyRef = useRef<Turn[]>([]);

  phaseRef.current = phase;
  mutedRef.current = muted;
  busyRef.current = busy;
  dispatchedKindRef.current = dispatchedKind;
  runErrorRef.current = runError ?? null;
  voiceGenderRef.current = voiceGender;
  historyRef.current = history;

  /* ── Orb activity feed ────────────────────────────────────────────────
     The beui liquid orb takes a 0–1 activity level. While listening it is
     driven by the user's REAL mic level (a private analyser — the visual
     component itself never touches the microphone); while speaking it
     follows a voice-like envelope; otherwise a slow, calm pulse. */
  const orbActivity = useMotionValue(0);
  const analyserRef = useRef<AnalyserNode | null>(null);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let cancelled = false;
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((s) => {
          if (cancelled) {
            s.getTracks().forEach((t) => t.stop());
            return;
          }
          stream = s;
          const AC =
            window.AudioContext ??
            (window as unknown as { webkitAudioContext?: typeof AudioContext })
              .webkitAudioContext;
          if (!AC) return;
          ctx = new AC();
          const src = ctx.createMediaStreamSource(s);
          const an = ctx.createAnalyser();
          an.fftSize = 512;
          src.connect(an);
          analyserRef.current = an;
        })
        .catch(() => {
          /* mic level unavailable — the orb animates from the phase alone */
        });
    }
    return () => {
      cancelled = true;
      analyserRef.current = null;
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close().catch(() => {});
    };
  }, [open ]);

  useEffect(() => {
    if (!open) return;
    let raf = 0;
    const buf = new Uint8Array(new ArrayBuffer(512));
    const tick = (t: number) => {
      const p = phaseRef.current;
      let v = 0.07 + 0.03 * Math.sin(t / 1400);
      if (p === "speaking") {
        v = 0.5 + 0.26 * Math.sin(t / 130) * Math.sin(t / 457) + 0.1 * Math.sin(t / 61);
      } else if (p === "thinking" || p === "building") {
        v = 0.22 + 0.07 * Math.sin(t / 300);
      } else if (p === "listening") {
        const an = analyserRef.current;
        if (an) {
          an.getByteTimeDomainData(buf);
          let sum = 0;
          for (const b of buf) sum += ((b - 128) / 128) ** 2;
          v = Math.sqrt(sum / buf.length) * 3.2;
        } else {
          v = 0.3 + 0.12 * Math.sin(t / 700);
        }
      }
      orbActivity.set(Math.max(0, Math.min(1, v)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, orbActivity]);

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
      const voice = pickTtsVoice(voiceGenderRef.current);
      if (voice) {
        utterance.voice = voice;
        if (voice.lang) utterance.lang = voice.lang;
      }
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
    // Always-on listening: continuous recognition that understands both
    // Hindi and English (hi-IN handles the mix Indian users actually
    // speak). It restarts itself whenever the browser ends a session.
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "hi-IN";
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
      let reply: {
        say: string;
        action: VoiceAction;
        voice?: VoiceGender | null;
        retryable?: boolean;
      };
      const askBrain = () =>
        turn({
          data: {
            transcript,
            history: historyRef.current.slice(-8),
            projectId: projectId ?? null,
          },
        });
      try {
        reply = await askBrain();
      } catch {
        reply = { say: "I could not think just then. Please say that once more.", action: null, voice: null, retryable: true };
      }
      // The free brain rate-limits in bursts (about one full turn a
      // minute): instead of failing the turn, wait out the window and
      // ask once more — the user just sees a longer "Thinking…".
      if (reply.retryable && sessionRef.current === session) {
        setSay("One moment — the brain is busy, still trying…");
        await new Promise((r) => setTimeout(r, 20_000));
        if (sessionRef.current !== session) return;
        try {
          reply = await askBrain();
        } catch {
          reply = { say: "I could not think just then. Please say that once more.", action: null, voice: null };
        }
      }
      if (sessionRef.current !== session) return;
      // One run at a time: never stack a second build/edit dispatch on top
      // of a live run — ask the user to repeat it once this one settles.
      if (
        reply.action &&
        (reply.action.type === "build" || reply.action.type === "edit") &&
        busyRef.current
      ) {
        reply = {
          say: "I'm still working on the current one. Say that again as soon as it finishes and I'll start it right away.",
          action: null,
        };
      }
      // A spoken "switch to a male / female voice" lands here: apply and
      // persist it BEFORE speaking, so the confirmation itself is spoken
      // in the voice the user just asked for.
      if (reply.voice === "male" || reply.voice === "female") {
        voiceGenderRef.current = reply.voice;
        setVoiceGender(reply.voice);
        try {
          localStorage.setItem("bw.orb.voice", reply.voice);
        } catch {
          /* private mode — the choice lasts this session */
        }
      }
      const nextHistory: Turn[] = [
        ...historyRef.current,
        ...(transcript === "(session started)"
          ? []
          : [{ role: "user" as const, text: transcript }]),
        { role: "agent" as const, text: reply.say },
      ].slice(-10);
      setHistory(nextHistory);
      setSay(reply.say);
      if (reply.action) {
        if (reply.action.type === "build" || reply.action.type === "edit") {
          setDispatchedKind(reply.action.type);
        }
        onAction(reply.action);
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
    [onAction, projectId, setPhaseBoth, speak, startListening, stopListening, turn],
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
    setDispatchedKind(null);
    setTyped("");
    setPhaseBoth("starting");
    // Warm the TTS voice list (browsers load it asynchronously).
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
    }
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
      if (dispatchedKindRef.current && phaseRef.current !== "speaking" && phaseRef.current !== "thinking") {
        setPhaseBoth("building");
      }
    } else if (wasBusyRef.current && dispatchedKindRef.current) {
      wasBusyRef.current = false;
      const kind = dispatchedKindRef.current;
      setDispatchedKind(null);
      const session = sessionRef.current;
      const line = runErrorRef.current
        ? "That run hit a problem — the details are in the chat. Tell me how you'd like to retry."
        : kind === "edit"
          ? "Done — the change is finished. Tell me what to adjust, or what to build next."
          : "Done — your site is ready. Tell me what to change, or what to build next.";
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

      {/* Orb — the beui liquid sphere, fed the live activity level */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center" aria-hidden>
        <VoiceOrbVisual
          activity={orbActivity}
          aria-label="Voice agent"
          className="w-[min(62vw,320px)]"
        />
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
            {/* The only voice control: mute / unmute the spoken replies.
                Listening is always on — there is no mic button. */}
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

          {/* Typed fallback — same brain, same pipeline, for when the mic
              is unavailable or denied. */}
          <form
            className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              const text = typed.trim();
              if (!text || phase === "thinking") return;
              setTyped("");
              void submitTurn(text);
            }}
          >
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="…or type a command here"
              aria-label="Type a command for the voice agent"
              className="h-9 min-w-0 flex-1 rounded-full border border-white/12 bg-white/5 px-3.5 text-[13px] text-white placeholder:text-white/35 focus:border-white/30 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send command"
              disabled={!typed.trim() || phase === "thinking"}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-40"
            >
              <SendHorizontal size={15} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default VoiceOrb;
