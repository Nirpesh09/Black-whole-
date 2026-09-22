import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowUp,
  Gauge,
  Loader2,
  Paperclip,
  Rocket,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getSuggestions } from "@/lib/suggestions.functions";
import { trackBehavior } from "@/lib/checkpoints.functions";
import { V } from "./v0-theme";

const FRAMEWORKS = ["Next.js", "React", "Landing page", "Dashboard", "Mobile app"] as const;

const SUGGESTIONS = [
  { label: "SaaS landing page with pricing", icon: Rocket },
  { label: "Analytics dashboard with charts", icon: Gauge },
  { label: "AI chat interface", icon: Sparkles },
  { label: "Portfolio with 3D hero", icon: Wand2 },
] as const;

type Mode = "power" | "max";

export function PromptComposer({
  displayName,
  greeting,
  onSubmit,
  creating,
}: {
  displayName: string;
  greeting: string;
  onSubmit: (prompt: string) => void;
  creating: boolean;
}) {
  const reduce = useReducedMotion();
  const [value, setValue] = useState("");
  const [framework, setFramework] = useState<string>("Next.js");
  const [mode, setMode] = useState<Mode>("power");
  const [focused, setFocused] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  function submit() {
    const prompt = value.trim();
    if (!prompt || creating) return;
    onSubmit(`${prompt}${framework ? ` — build with ${framework}` : ""}`);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    const composing = e.nativeEvent.isComposing || e.keyCode === 229;
    if (e.key === "Enter" && !e.shiftKey && !composing) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <section className="relative">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="text-center"
      >
        <div
          className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold"
          style={{ background: V.panel, border: `1px solid ${V.border}`, color: V.muted }}
        >
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" style={{ background: V.emerald }} />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: V.emerald }} />
          </span>
          {greeting}, {displayName}
        </div>
        <h1 className="text-balance text-4xl font-semibold tracking-[-0.04em] sm:text-[3.25rem]" style={{ color: V.text }}>
          What do you want to{" "}
          <span
            style={{
              backgroundImage: "linear-gradient(90deg, #a5b4fc, #22d3ee 55%, #8b5cf6)",
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              color: "transparent",
            }}
          >
            build
          </span>
          ?
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-[14px] leading-6" style={{ color: V.muted }}>
          Describe an idea in plain words. Warp plans it, writes the code, and ships a live site.
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 22, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        className="relative mx-auto mt-8 max-w-2xl"
      >
        {/* animated glow border */}
        {!reduce && (
          <motion.div
            aria-hidden="true"
            className="absolute -inset-px rounded-[26px] opacity-70 blur-md"
            style={{ background: "linear-gradient(120deg, rgba(99,102,241,0.5), rgba(34,211,238,0.35), rgba(139,92,246,0.5))" }}
            animate={{ opacity: focused ? 0.9 : 0.4 }}
            transition={{ duration: 0.4 }}
          />
        )}
        <div
          className="relative rounded-[24px] p-2.5"
          style={{ background: V.surface, border: `1px solid ${focused ? V.borderStrong : V.border}` }}
        >
          <textarea
            ref={ref}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            rows={3}
            placeholder="A modern SaaS landing page with a hero, feature grid, pricing tiers, and a waitlist form…"
            className="w-full resize-none bg-transparent px-3.5 py-3 text-[15px] leading-6 outline-none"
            style={{ color: V.text }}
          />

          <div className="flex flex-wrap items-center gap-2 px-2 pb-1 pt-1">
            <button
              type="button"
              className="grid h-9 w-9 place-items-center rounded-xl transition hover:bg-white/[0.06]"
              style={{ border: `1px solid ${V.border}`, color: V.muted }}
              aria-label="Attach a file"
            >
              <Paperclip className="h-4 w-4" />
            </button>

            <ModeToggle mode={mode} setMode={setMode} />

            <div className="ml-auto flex items-center gap-2">
              <span className="hidden text-[11px] sm:inline" style={{ color: V.faint }}>
                {value.trim().length > 0 ? `${value.trim().length} chars` : "⏎ to build · ⇧⏎ new line"}
              </span>
              <button
                type="button"
                onClick={submit}
                disabled={!value.trim() || creating}
                className="grid h-10 w-10 place-items-center rounded-xl text-black transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40"
                style={{ background: "linear-gradient(140deg,#6366f1,#22d3ee)", color: "#07070a", boxShadow: "0 8px 24px -10px rgba(99,102,241,0.6)" }}
                aria-label="Build project"
              >
                {creating ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* framework chips */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {FRAMEWORKS.map((f) => {
            const active = framework === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => setFramework(active ? "" : f)}
                className="rounded-full px-3 py-1.5 text-[12px] font-medium transition"
                style={
                  active
                    ? { background: V.panelStrong, border: `1px solid ${V.borderStrong}`, color: V.text }
                    : { background: "transparent", border: `1px solid ${V.border}`, color: V.muted }
                }
              >
                {f}
              </button>
            );
          })}
        </div>
      </motion.div>

      <PersonalSuggestions
        onPick={(text) => {
          setValue(text);
          ref.current?.focus();
        }}
      />

      {/* suggestion cards */}
      <div className="mx-auto mt-6 grid max-w-2xl gap-2.5 sm:grid-cols-2">
        {SUGGESTIONS.map((s, i) => {
          const Icon = s.icon;
          return (
            <motion.button
              key={s.label}
              type="button"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 + i * 0.05 }}
              onClick={() => {
                setValue(s.label);
                ref.current?.focus();
              }}
              className="group flex items-center gap-3 rounded-2xl px-4 py-3 text-left transition hover:-translate-y-0.5"
              style={{ background: V.panel, border: `1px solid ${V.border}` }}
            >
              <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg transition group-hover:scale-110"
                style={{ background: V.panelStrong, color: V.cyan }}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="text-[13px] font-medium" style={{ color: V.muted }}>
                {s.label}
              </span>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}

/**
 * D2 — chips built only from this user's real recorded behaviour. When the
 * server finds no real signal, nothing renders.
 */
function PersonalSuggestions({ onPick }: { onPick: (text: string) => void }) {
  const fn = useServerFn(getSuggestions);
  const track = useServerFn(trackBehavior);
  const { data } = useQuery({ queryKey: ["promptSuggestions"], queryFn: () => fn() });
  if (!data || data.length === 0) return null;

  return (
    <div className="mx-auto mt-6 max-w-2xl">
      <p className="mb-2 text-[11px] font-medium" style={{ color: V.faint }}>
        Based on what you've been building
      </p>
      <div className="flex flex-col gap-2">
        {data.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              onPick(s.text);
              void track({ data: { eventType: "suggestion_click", eventTarget: s.id } });
            }}
            className="rounded-2xl px-4 py-3 text-left transition hover:-translate-y-0.5"
            style={{ background: V.panel, border: `1px solid ${V.border}` }}
          >
            <span className="block text-[13px] leading-5" style={{ color: V.text }}>
              {s.text}
            </span>
            <span className="mt-1 block text-[11px]" style={{ color: V.faint }}>
              Because {s.because}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ModeToggle({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
  return (
    <div className="flex items-center gap-1 rounded-xl p-1" style={{ background: V.panel, border: `1px solid ${V.border}` }}>
      {(["power", "max"] as const).map((m) => {
        const active = mode === m;
        return (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold capitalize transition"
            style={active ? { background: V.panelStrong, color: V.text } : { color: V.faint }}
          >
            {m === "power" ? <Gauge className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
            {m}
          </button>
        );
      })}
    </div>
  );
}
