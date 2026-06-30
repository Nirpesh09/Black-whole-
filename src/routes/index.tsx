import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp, Plus, Loader2, X, Globe, ArrowRight,
  Wand2, Check, Zap, ChevronDown, ExternalLink, Bot,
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
  const queryClient = useQueryClient();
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
      // Credits were deducted server-side (submit + analysis) — refresh balance.
      queryClient.invalidateQueries({ queryKey: ["me"] });
      const spent = (res.submitCost ?? 0) + (res.analysisCost ?? 0);
      if (spent > 0) toast.success(`−${spent} credits (submit + analysis)`);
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
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.startsWith("INSUFFICIENT_CREDITS")) {
        const [, need, have] = msg.split(":");
        setAnalyzing(false);
        toast.error(`Not enough credits — need ${need}, you have ${have}.`);
        return;
      }
      /* skip clarification on other errors */
    }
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
    <div className="relative min-h-screen">
      <HomeBackground entered />

      {/* ── Floating pill navbar ── */}
      <header className="fixed top-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 items-center justify-between gap-4 rounded-full border border-black/8 bg-white/80 px-5 py-2.5 shadow-sm backdrop-blur-xl">
        <Link to="/">
          <CosmicWordmark />
        </Link>
        <nav role="navigation" aria-label="Main navigation" className="hidden items-center gap-1 sm:flex">
          <Link to="/pricing" className="rounded-full px-3 py-1.5 text-sm text-gray-500 transition-colors hover:bg-black/5 hover:text-gray-800">
            Pricing
          </Link>
          <Link to="/showcase" className="rounded-full px-3 py-1.5 text-sm text-gray-500 transition-colors hover:bg-black/5 hover:text-gray-800">
            Showcase
          </Link>
          <button onClick={() => setPluginsOpen(true)} className="rounded-full px-3 py-1.5 text-sm text-gray-500 transition-colors hover:bg-black/5 hover:text-gray-800">
            Plugins
          </button>
        </nav>
        <div className="flex items-center gap-2">
          {credits !== null && (
            <span className="flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              <Zap className="h-3 w-3" /> {credits}
            </span>
          )}
          <UserMenu />
        </div>
      </header>

      <PluginsDialog open={pluginsOpen} onOpenChange={setPluginsOpen} connected={connected} onToggle={toggle} />

      {/* ── Hero ── */}
      <main id="main-content" className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-4 pb-20 pt-24">
        <motion.div
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="w-full text-center"
        >
          {/* Brand name */}
          <h1 className="mb-4 font-display text-[clamp(3.2rem,11vw,7.5rem)] font-700 leading-none tracking-tight text-gradient-cosmic drop-shadow-[0_2px_24px_rgba(140,90,255,0.25)]">
            Warp
          </h1>

          {/* Tagline */}
          <p className="mx-auto mb-10 max-w-lg text-balance text-lg leading-relaxed text-gray-700 drop-shadow-[0_1px_3px_rgba(255,255,255,0.8)]">
            Warp your idea into a website — in seconds.
          </p>

          {/* ── Prompt box ── */}
          <motion.div
            animate={{
              boxShadow: focused
                ? "0 0 0 2px rgba(120,80,255,0.45), 0 8px 50px rgba(120,80,255,0.18)"
                : "0 2px 24px rgba(0,0,0,0.10), 0 0 0 1px rgba(0,0,0,0.07)",
            }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden rounded-3xl bg-white/88 backdrop-blur-2xl"
            style={{ backgroundColor: "rgba(255,255,255,0.88)" }}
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
                  className="max-h-[200px] min-h-[1.5rem] w-full resize-none bg-transparent text-[16px] text-gray-800 outline-none placeholder:text-gray-400"
                  options={MENTION_OPTIONS}
                />
              </div>

              {/* Submit button */}
              <button
                onClick={() => submit()}
                disabled={!prompt.trim() || busy}
                className="mb-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-cosmic text-white shadow-lg transition-all hover:scale-105 hover:opacity-90 disabled:scale-100 disabled:opacity-30"
                aria-label="Build"
              >
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
              </button>
            </div>

            {/* Bottom bar: attach + plugins + model selector */}
            <div className="flex items-center gap-1 border-t border-black/6 px-3 py-2">
              <input ref={fileRef} type="file" multiple accept="image/*,.pdf,.txt,.md" className="hidden" onChange={onFiles} />
              <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-gray-400 transition-colors hover:bg-black/5 hover:text-gray-700" aria-label="Attach">
                <Plus className="h-3.5 w-3.5" /> Attach
              </button>
              <button onClick={() => setPluginsOpen(true)} className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-gray-400 transition-colors hover:bg-black/5 hover:text-gray-700">
                Plugins {connectedList.length > 0 && <span className="rounded-full bg-primary/15 px-1 text-[9px] text-primary">{connectedList.length}</span>}
              </button>

              <div className="ml-auto relative">
                <button onClick={() => setModelOpen((o) => !o)} className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-gray-400 transition-colors hover:bg-black/5 hover:text-gray-700">
                  {currentModel.label} <ChevronDown className="h-3 w-3" />
                </button>
                <AnimatePresence>
                  {modelOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={{ duration: 0.14 }}
                      className="absolute bottom-full right-0 mb-1.5 z-50 w-48 rounded-2xl border border-black/8 bg-white p-1.5 shadow-xl"
                    >
                      {MODEL_OPTIONS.map((m) => (
                        <button key={m.id} onClick={() => selectModel(m.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-gray-50 ${selectedModel === m.id ? "text-gray-900" : "text-gray-500"}`}
                        >
                          <div>
                            <div className="text-sm font-medium">{m.label}</div>
                            <div className="text-[11px] text-gray-400">{m.sub}</div>
                          </div>
                          {selectedModel === m.id && <div className="h-1.5 w-1.5 rounded-full bg-primary" />}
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
                className="mt-3 rounded-3xl border border-black/7 bg-white/88 p-5 text-left shadow-sm backdrop-blur-2xl"
                style={{ backgroundColor: "rgba(255,255,255,0.88)" }}
              >
                <div className="mb-4 flex items-start justify-between gap-3">
                  <p className="text-sm leading-relaxed text-gray-600">{clarifying.intro}</p>
                  <div className="flex shrink-0 gap-2">
                    <button onClick={autoAnswer} className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20">
                      <Wand2 className="h-3.5 w-3.5" /> Auto-answer
                    </button>
                    <button onClick={() => setClarifying(null)} className="grid h-7 w-7 place-items-center rounded-full text-gray-400 transition-colors hover:bg-black/5 hover:text-gray-700">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  {clarifying.questions.map((q, qi) => (
                    <div key={qi}>
                      <p className="mb-2 text-sm font-medium text-gray-800">{q.question}</p>
                      <div className="flex flex-wrap gap-2">
                        {q.options.map((opt, oi) => {
                          const selected = clarifying.answers[qi] === opt;
                          const suggested = oi === q.suggested && clarifying.answers[qi] === null;
                          return (
                            <button key={oi} onClick={() => selectAnswer(qi, opt)}
                              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-all ${
                                selected   ? "border-primary/50 bg-primary/10 text-primary"
                                : suggested ? "border-black/15 bg-black/5 text-gray-700"
                                :             "border-black/10 bg-transparent text-gray-500 hover:border-black/20 hover:text-gray-800"
                              }`}
                            >
                              {selected && <Check className="h-3 w-3 shrink-0 text-primary" />}
                              {opt}
                              {suggested && !selected && <span className="rounded-full bg-black/8 px-1.5 text-[9px] text-gray-500">suggested</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex items-center justify-between">
                  <p className="text-xs text-gray-400">
                    {clarifying.answers.every((a) => a !== null)
                      ? "All answered — ready!"
                      : `${clarifying.answers.filter((a) => a !== null).length} / ${clarifying.questions.length} answered`}
                  </p>
                  <button onClick={buildWithAnswers} disabled={submitting}
                    className="flex items-center gap-2 rounded-full bg-gradient-cosmic px-5 py-2 text-sm font-semibold text-white transition-all hover:scale-105 hover:shadow-lg disabled:scale-100 disabled:opacity-50"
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
                  className="rounded-full border border-black/10 bg-white/75 px-4 py-1.5 text-sm text-gray-600 shadow-sm backdrop-blur transition-colors hover:border-black/15 hover:bg-white hover:text-gray-900 disabled:opacity-40"
                >
                  {s}
                </button>
              ))}
            </motion.div>
          )}

          {/* ── Superagent CTA ── */}
          {!clarifying && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45 }}
              className="mt-6 flex justify-center"
            >
              <Link
                to="/agent"
                className="group flex items-center gap-2 rounded-full border border-primary/20 bg-white/80 px-4 py-2 text-sm font-medium text-gray-700 shadow-sm backdrop-blur transition-all hover:border-primary/40 hover:bg-white hover:shadow-md"
              >
                <Bot className="h-4 w-4 text-primary" />
                Create your automation with Superagent
                <span className="rounded-full bg-gradient-cosmic px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                  New
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-primary transition-transform group-hover:translate-x-0.5" />
              </Link>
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
              <p className="text-xs font-medium uppercase tracking-widest text-gray-500 drop-shadow-[0_1px_2px_rgba(255,255,255,0.8)]">Recent</p>
              <Link to="/showcase" className="flex items-center gap-1 text-xs text-gray-500 transition-colors hover:text-gray-800">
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
                  className="group rounded-2xl border border-black/8 bg-white/85 p-4 shadow-sm backdrop-blur-md transition-all hover:border-black/12 hover:bg-white hover:shadow-md"
                  style={{ backgroundColor: "rgba(255,255,255,0.85)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-sm font-semibold text-gray-800">{p.name}</h3>
                    {p.published
                      ? <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-600 border border-emerald-200"><Globe className="h-2.5 w-2.5" />Live</span>
                      : <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] capitalize text-gray-500">{p.status}</span>
                    }
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-gray-500">{p.prompt || "No description"}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[11px] text-gray-400">
                      @{me?.profile?.display_name ?? "you"}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-primary opacity-0 transition-opacity group-hover:opacity-100">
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
