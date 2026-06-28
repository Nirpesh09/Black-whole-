import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUp, Plus, Loader2, X, Globe, ArrowRight,
  Wand2, Check, Zap, ChevronDown, ExternalLink,
} from "lucide-react";
import { HomeBackground } from "@/components/cosmic/home-background";
import { CosmicWordmark } from "@/components/cosmic/cosmic-logo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { PluginsDialog, useConnectedPlugins, getConnectedPromptContext, PLUGINS } from "@/components/cosmic/plugins-dialog";
import { AtMentionTextarea } from "@/components/cosmic/at-mention";
import { useEnsureSetup, useRedeemReferral, useMe } from "@/hooks/use-me";
import { useAuth } from "@/hooks/use-auth";
import { createProject, listProjects } from "@/lib/projects.functions";
import { analyzePrompt } from "@/lib/agent.functions";

export type AIModel = "gpt-4o-mini" | "gemini-flash";

type ClarifyQuestion = { question: string; options: string[]; suggested: number };
type ClarifyState = {
  intro: string;
  questions: ClarifyQuestion[];
  answers: (string | null)[];
  pendingPrompt: string;
};

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    links: [{ rel: "canonical", href: "https://cosmicagent.lovable.app/" }],
  }),
  component: HomePage,
});

const SUGGESTIONS = [
  "A SaaS dashboard landing page",
  "A sleek personal portfolio",
  "A coffee shop website",
  "A startup pricing page",
];

const MENTION_OPTIONS = PLUGINS.map((p) => ({
  id: p.id, name: p.name, desc: p.desc, icon: p.icon, tint: p.tint,
}));

const MODEL_OPTIONS: { id: AIModel; label: string; sub: string }[] = [
  { id: "gpt-4o-mini",   label: "GPT-4o mini",    sub: "Fast & capable" },
  { id: "gemini-flash",  label: "Gemini Flash",   sub: "Ultra-fast" },
];

const PLACEHOLDER_PROMPTS = [
  "A landing page for my coffee shop…",
  "A SaaS dashboard with dark mode…",
  "A personal portfolio to showcase my work…",
  "A startup pricing page with three tiers…",
  "An e-commerce store for handmade goods…",
  "A restaurant menu with online ordering…",
  "A booking system for my salon…",
  "A travel blog with photo galleries…",
  "A minimalist app landing page…",
  "A fitness studio class schedule…",
];

function AnimatedPlaceholder({ visible }: { visible: boolean }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const id = setInterval(() => {
      setIndex((i) => (i + 1) % PLACEHOLDER_PROMPTS.length);
    }, 2200);
    return () => clearInterval(id);
  }, [visible]);

  return (
    <AnimatePresence mode="wait">
      {visible && (
        <motion.span
          key={index}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -5 }}
          transition={{ duration: 0.35, ease: "easeInOut" }}
          className="pointer-events-none absolute left-0 top-0 select-none text-[16px] leading-normal text-white/32"
        >
          {PLACEHOLDER_PROMPTS[index]}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

function HomePage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const ensure = useEnsureSetup();
  const create = useServerFn(createProject);
  const analyze = useServerFn(analyzePrompt);
  const { data: me } = useMe(!!user);
  const projectsQ = useQuery({
    queryKey: ["projects"],
    queryFn: () => listProjects(),
    enabled: !!user,
  });

  const [prompt, setPrompt]           = useState("");
  const [focused, setFocused]         = useState(false);
  const [submitting, setSubmitting]   = useState(false);
  const [analyzing, setAnalyzing]     = useState(false);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [pluginsOpen, setPluginsOpen] = useState(false);
  const [modelOpen, setModelOpen]     = useState(false);
  const [selectedModel, setSelectedModel] = useState<AIModel>("gpt-4o-mini");
  const [clarifying, setClarifying]   = useState<ClarifyState | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const taRef   = useRef<HTMLTextAreaElement>(null);
  const redeemReferral = useRedeemReferral();
  const { connected, toggle, connectedList } = useConnectedPlugins();

  const credits = me?.credits?.balance ?? null;
  const currentModel = MODEL_OPTIONS.find((m) => m.id === selectedModel) ?? MODEL_OPTIONS[0];
  const busy = submitting || analyzing;

  useEffect(() => {
    const stored = localStorage.getItem("cosmic_model") as AIModel | null;
    if (stored && MODEL_OPTIONS.some((m) => m.id === stored)) setSelectedModel(stored);
  }, []);

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth" });
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      await ensure().catch(() => {});
      try {
        const code = localStorage.getItem("cosmic_ref_code");
        if (code) {
          const res = await redeemReferral(code);
          localStorage.removeItem("cosmic_ref_code");
          if (res.ok) toast.success(`+${res.bonus} credits from referral!`);
        }
      } catch { /* ignore */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    const ta = taRef.current;
    if (ta) {
      ta.style.height = "auto";
      ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
    }
  }, [prompt]);

  function selectModel(id: AIModel) {
    setSelectedModel(id);
    localStorage.setItem("cosmic_model", id);
    setModelOpen(false);
  }

  function buildResolvedPrompt(raw: string) {
    let resolved = raw;
    for (const p of PLUGINS) {
      const re = new RegExp(`@${p.name}\\b`, "gi");
      if (re.test(resolved)) resolved = resolved.replace(re, `${p.name} (${p.promptHint})`);
    }
    const ctx = getConnectedPromptContext(connected);
    const att = attachments.length ? `[Attachments: ${attachments.join(", ")}]` : "";
    return [resolved, att, ctx].filter(Boolean).join("\n\n");
  }

  async function navigateToWorkspace(fullPrompt: string) {
    setSubmitting(true);
    try {
      const project = await create({ data: { prompt: fullPrompt } });
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        search: { fresh: true },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start project");
      setSubmitting(false);
    }
  }

  const submit = useCallback(async (text?: string) => {
    const value = (text ?? prompt).trim();
    if (!value || busy) return;

    setClarifying(null);
    setAnalyzing(true);
    try {
      const res = await analyze({ data: { prompt: value, model: selectedModel } });
      if (res.needsClarification && res.questions.length > 0) {
        setClarifying({
          intro: res.intro,
          questions: res.questions,
          answers: res.questions.map(() => null),
          pendingPrompt: value,
        });
        setAnalyzing(false);
        return;
      }
    } catch { /* skip clarification on error */ }
    setAnalyzing(false);
    await navigateToWorkspace(buildResolvedPrompt(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, busy, selectedModel, connected, attachments]);

  function selectAnswer(qi: number, opt: string) {
    if (!clarifying) return;
    setClarifying({ ...clarifying, answers: clarifying.answers.map((a, i) => i === qi ? opt : a) });
  }

  function autoAnswer() {
    if (!clarifying) return;
    setClarifying({ ...clarifying, answers: clarifying.questions.map((q) => q.options[q.suggested]) });
  }

  async function buildWithAnswers() {
    if (!clarifying) return;
    const answers = clarifying.questions.map((q, i) => ({
      q: q.question,
      a: clarifying.answers[i] ?? q.options[q.suggested],
    }));
    const ctx = answers.map((x) => `- ${x.q}: ${x.a}`).join("\n");
    const full = buildResolvedPrompt(`${clarifying.pendingPrompt}\n\nUser preferences:\n${ctx}`);
    setClarifying(null);
    await navigateToWorkspace(full);
  }

  function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length) {
      setAttachments((p) => [...p, ...files.map((f) => f.name)].slice(0, 5));
      toast.success(`${files.length} file(s) attached`);
    }
    e.target.value = "";
  }

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <HomeBackground entered={false} />
        <Loader2 className="h-8 w-8 animate-spin text-white/40" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen text-white">
      <HomeBackground entered />

      {/* ── Floating pill navbar ── */}
      <header className="fixed top-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 items-center justify-between gap-4 rounded-full border border-white/12 bg-white/8 px-5 py-2.5 backdrop-blur-xl">
        <Link to="/">
          <CosmicWordmark className="text-white" />
        </Link>
        <nav className="hidden items-center gap-1 sm:flex">
          <Link to="/showcase" className="rounded-full px-3 py-1.5 text-sm text-white/60 transition-colors hover:bg-white/10 hover:text-white">
            Showcase
          </Link>
          <button onClick={() => setPluginsOpen(true)} className="rounded-full px-3 py-1.5 text-sm text-white/60 transition-colors hover:bg-white/10 hover:text-white">
            Plugins
          </button>
        </nav>
        <div className="flex items-center gap-2">
          {credits !== null && (
            <span className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/80">
              <Zap className="h-3 w-3 text-yellow-300" /> {credits}
            </span>
          )}
          <UserMenu />
        </div>
      </header>

      <PluginsDialog open={pluginsOpen} onOpenChange={setPluginsOpen} connected={connected} onToggle={toggle} />

      {/* ── Hero ── */}
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-4 pb-20 pt-24">
        <motion.div
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="w-full text-center"
        >
          {/* Brand name — big italic serif like anything.com */}
          <h1 className="mb-4 font-serif text-[clamp(3.5rem,12vw,8rem)] font-light italic leading-none tracking-tight text-white drop-shadow-[0_2px_40px_rgba(200,160,255,0.5)]">
            Cosmic
          </h1>

          {/* Tagline */}
          <p className="mx-auto mb-10 max-w-lg text-balance text-lg leading-relaxed text-white/65">
            Turn your words into a live website — planned, built, and published by AI in minutes.
          </p>

          {/* ── Prompt box (glass card, anything.com style) ── */}
          <motion.div
            animate={{
              boxShadow: focused
                ? "0 0 0 1.5px rgba(180,140,255,0.6), 0 8px 60px rgba(140,90,255,0.3)"
                : "0 0 0 1px rgba(255,255,255,0.12), 0 8px 32px rgba(0,0,0,0.35)",
            }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden rounded-3xl bg-white/10 backdrop-blur-2xl"
          >
            {/* Plugin chips */}
            {connectedList.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-4 pt-3">
                {connectedList.map((p) => {
                  const Icon = p.icon;
                  return (
                    <span key={p.id} className="flex items-center gap-1 rounded-full bg-white/15 pl-2 pr-1.5 py-0.5 text-[11px] text-white/80">
                      <Icon className="h-3 w-3" />{p.name}
                      <button onClick={() => toggle(p.id)} className="ml-0.5 rounded-full p-0.5 hover:bg-white/20"><X className="h-2.5 w-2.5" /></button>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Attachment chips */}
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-4 pt-2">
                {attachments.map((a, i) => (
                  <span key={i} className="flex items-center gap-1 rounded-md bg-white/15 px-2 py-1 text-xs text-white/80">
                    {a}
                    <button onClick={() => setAttachments((p) => p.filter((_, idx) => idx !== i))}><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-end gap-3 px-4 py-3">
              {/* Animated cycling placeholder sits behind the textarea */}
              <div className="relative flex-1 py-1">
                <AnimatedPlaceholder visible={!prompt && !focused} />
                <AtMentionTextarea
                  textareaRef={taRef}
                  value={prompt}
                  onChange={setPrompt}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
                  }}
                  rows={1}
                  placeholder=""
                  className="max-h-[200px] min-h-[1.5rem] w-full resize-none bg-transparent text-[16px] text-white outline-none"
                  options={MENTION_OPTIONS}
                />
              </div>

              {/* Submit button — round arrow like anything.com */}
              <button
                onClick={() => submit()}
                disabled={!prompt.trim() || busy}
                className="mb-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-black shadow-lg transition-all hover:scale-105 hover:shadow-white/20 disabled:scale-100 disabled:opacity-30"
                aria-label="Build"
              >
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
              </button>
            </div>

            {/* Bottom bar: attach + plugins + model selector */}
            <div className="flex items-center gap-1 border-t border-white/10 px-3 py-2">
              <input ref={fileRef} type="file" multiple accept="image/*,.pdf,.txt,.md" className="hidden" onChange={onFiles} />
              <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-white/50 transition-colors hover:bg-white/10 hover:text-white/80" aria-label="Attach">
                <Plus className="h-3.5 w-3.5" /> Attach
              </button>
              <button onClick={() => setPluginsOpen(true)} className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-white/50 transition-colors hover:bg-white/10 hover:text-white/80">
                Plugins {connectedList.length > 0 && <span className="rounded-full bg-white/20 px-1 text-[9px]">{connectedList.length}</span>}
              </button>

              <div className="ml-auto relative">
                <button onClick={() => setModelOpen((o) => !o)} className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-white/50 transition-colors hover:bg-white/10 hover:text-white/80">
                  {currentModel.label} <ChevronDown className="h-3 w-3" />
                </button>
                <AnimatePresence>
                  {modelOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={{ duration: 0.14 }}
                      className="absolute bottom-full right-0 mb-1.5 z-50 w-48 rounded-2xl border border-white/15 bg-black/70 p-1.5 shadow-2xl backdrop-blur-2xl"
                    >
                      {MODEL_OPTIONS.map((m) => (
                        <button key={m.id} onClick={() => selectModel(m.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/10 ${selectedModel === m.id ? "text-white" : "text-white/60"}`}
                        >
                          <div>
                            <div className="text-sm font-medium">{m.label}</div>
                            <div className="text-[11px] text-white/40">{m.sub}</div>
                          </div>
                          {selectedModel === m.id && <div className="h-1.5 w-1.5 rounded-full bg-purple-400" />}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>

          {/* ── Auto-clarification panel ── */}
          <AnimatePresence>
            {clarifying && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="mt-3 rounded-3xl border border-white/12 bg-white/8 p-5 text-left backdrop-blur-2xl"
              >
                <div className="mb-4 flex items-start justify-between gap-3">
                  <p className="text-sm leading-relaxed text-white/70">{clarifying.intro}</p>
                  <div className="flex shrink-0 gap-2">
                    <button onClick={autoAnswer} className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/25">
                      <Wand2 className="h-3.5 w-3.5" /> Auto-answer
                    </button>
                    <button onClick={() => setClarifying(null)} className="grid h-7 w-7 place-items-center rounded-full text-white/40 transition-colors hover:bg-white/10 hover:text-white">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  {clarifying.questions.map((q, qi) => (
                    <div key={qi}>
                      <p className="mb-2 text-sm font-medium text-white/90">{q.question}</p>
                      <div className="flex flex-wrap gap-2">
                        {q.options.map((opt, oi) => {
                          const selected = clarifying.answers[qi] === opt;
                          const suggested = oi === q.suggested && clarifying.answers[qi] === null;
                          return (
                            <button key={oi} onClick={() => selectAnswer(qi, opt)}
                              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-all ${
                                selected   ? "border-purple-400/60 bg-purple-500/20 text-white"
                                : suggested ? "border-white/30 bg-white/12 text-white/80"
                                :             "border-white/15 bg-white/5 text-white/50 hover:border-white/30 hover:text-white/80"
                              }`}
                            >
                              {selected && <Check className="h-3 w-3 shrink-0 text-purple-300" />}
                              {opt}
                              {suggested && !selected && <span className="rounded-full bg-white/15 px-1.5 text-[9px] text-white/40">suggested</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex items-center justify-between">
                  <p className="text-xs text-white/35">
                    {clarifying.answers.every((a) => a !== null)
                      ? "All answered — ready!"
                      : `${clarifying.answers.filter((a) => a !== null).length} / ${clarifying.questions.length} answered`}
                  </p>
                  <button onClick={buildWithAnswers} disabled={submitting}
                    className="flex items-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-black transition-all hover:scale-105 hover:shadow-lg disabled:scale-100 disabled:opacity-50"
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
                    Build Now
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Suggestion chips */}
          {!clarifying && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.35 }}
              className="mt-5 flex flex-wrap justify-center gap-2"
            >
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => { setPrompt(s); submit(s); }}
                  disabled={busy}
                  className="rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-sm text-white/55 backdrop-blur transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white/80 disabled:opacity-40"
                >
                  {s}
                </button>
              ))}
            </motion.div>
          )}
        </motion.div>

        {/* ── Recent projects ── */}
        {projectsQ.data && projectsQ.data.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="mt-16 w-full"
          >
            <div className="mb-4 flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-widest text-white/35">Recent</p>
              <Link to="/showcase" className="flex items-center gap-1 text-xs text-white/40 transition-colors hover:text-white/70">
                Showcase <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {projectsQ.data.slice(0, 6).map((p) => (
                <Link
                  key={p.id}
                  to="/workspace/$projectId"
                  params={{ projectId: p.id }}
                  search={{}}
                  className="group rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md transition-all hover:border-white/30 hover:bg-white/15"
                  style={{ backgroundColor: "rgba(255,255,255,0.10)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-sm font-semibold text-white">{p.name}</h3>
                    {p.published
                      ? <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-medium text-emerald-300"><Globe className="h-2.5 w-2.5" />Live</span>
                      : <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-[10px] capitalize text-white/60">{p.status}</span>
                    }
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-white/55">{p.prompt || "No description"}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[11px] text-white/40">
                      @{me?.profile?.display_name ?? "you"}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-white/35 opacity-0 transition-opacity group-hover:opacity-100">
                      Open <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </main>
    </div>
  );
}
