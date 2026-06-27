import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUp, Plus, Loader2, X, LayoutGrid, Sparkles, Gift,
  Clock, Globe, ArrowRight, Puzzle, Zap, ChevronDown, Wand2, Check,
} from "lucide-react";
import { LiveClock } from "@/components/cosmic/cosmic-background";
import { HomeBackground } from "@/components/cosmic/home-background";
import { CosmicWordmark, CosmicLogo } from "@/components/cosmic/cosmic-logo";
import { UserMenu } from "@/components/cosmic/user-menu";
import { PluginsDialog, useConnectedPlugins, getConnectedPromptContext, PLUGINS } from "@/components/cosmic/plugins-dialog";
import { AtMentionTextarea } from "@/components/cosmic/at-mention";
import { Typewriter } from "@/components/cosmic/typewriter";
import { useEnsureSetup, useRedeemReferral, useMe } from "@/hooks/use-me";
import { useAuth } from "@/hooks/use-auth";
import { createProject, listProjects } from "@/lib/projects.functions";
import { analyzePrompt } from "@/lib/agent.functions";

export type AIModel = "gemini-flash" | "claude-opus";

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
  "Build a SaaS dashboard landing page",
  "Create a sleek personal portfolio",
  "Design a coffee shop website",
  "Make a startup pricing page",
];

const MENTION_OPTIONS = PLUGINS.map((p) => ({
  id: p.id, name: p.name, desc: p.desc, icon: p.icon, tint: p.tint,
}));

const MODEL_OPTIONS: { id: AIModel; label: string; description: string; badge?: string }[] = [
  { id: "gemini-flash", label: "Gemini Flash", description: "Fast & efficient" },
  { id: "claude-opus",  label: "Claude Opus 4.6", description: "Most capable", badge: "Best" },
];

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

  const [prompt, setPrompt] = useState("");
  const [focused, setFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [pluginsOpen, setPluginsOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [selectedModel, setSelectedModel] = useState<AIModel>("gemini-flash");
  const [bonus, setBonus] = useState<number | null>(null);
  const [clarifying, setClarifying] = useState<ClarifyState | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const redeemReferral = useRedeemReferral();
  const { connected, toggle, connectedList } = useConnectedPlugins();
  const [entered, setEntered] = useState(false);

  const credits = me?.credits?.balance ?? null;
  const currentModelInfo = MODEL_OPTIONS.find((m) => m.id === selectedModel) ?? MODEL_OPTIONS[0];
  const busy = submitting || analyzing;

  // Sync model preference from localStorage after mount
  useEffect(() => {
    const stored = localStorage.getItem("cosmic_model") as AIModel | null;
    if (stored) setSelectedModel(stored);
  }, []);

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth" });
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!loading && user) {
      const t = setTimeout(() => setEntered(true), 200);
      return () => clearTimeout(t);
    }
  }, [loading, user]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      await ensure().catch(() => {});
      try {
        const code = localStorage.getItem("cosmic_ref_code");
        if (code) {
          const res = await redeemReferral(code);
          localStorage.removeItem("cosmic_ref_code");
          if (res.ok) setBonus(res.bonus);
        }
      } catch { /* ignore */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    const ta = taRef.current;
    if (ta) {
      ta.style.height = "auto";
      ta.style.height = Math.min(ta.scrollHeight, 220) + "px";
    }
  }, [prompt]);

  function selectModel(id: AIModel) {
    setSelectedModel(id);
    localStorage.setItem("cosmic_model", id);
    setModelOpen(false);
  }

  function buildResolvedPrompt(rawPrompt: string): string {
    let resolved = rawPrompt;
    for (const plugin of PLUGINS) {
      const re = new RegExp(`@${plugin.name}\\b`, "gi");
      if (re.test(resolved))
        resolved = resolved.replace(re, `${plugin.name} (${plugin.promptHint})`);
    }
    const ctx = getConnectedPromptContext(connected);
    const withAttachments = attachments.length
      ? `[Attachments: ${attachments.join(", ")}]` : "";
    return [resolved, withAttachments, ctx].filter(Boolean).join("\n\n");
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

  async function submit(text?: string) {
    const value = (text ?? prompt).trim();
    if (!value || busy) return;

    // Reset any previous clarification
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
    } catch {
      /* if analysis fails, continue without clarification */
    }

    setAnalyzing(false);
    await navigateToWorkspace(buildResolvedPrompt(value));
  }

  function selectAnswer(qi: number, option: string) {
    if (!clarifying) return;
    setClarifying({
      ...clarifying,
      answers: clarifying.answers.map((a, i) => (i === qi ? option : a)),
    });
  }

  function autoAnswer() {
    if (!clarifying) return;
    setClarifying({
      ...clarifying,
      answers: clarifying.questions.map((q) => q.options[q.suggested]),
    });
  }

  async function buildWithAnswers() {
    if (!clarifying) return;
    const answers = clarifying.questions.map((q, i) => ({
      question: q.question,
      answer: clarifying.answers[i] ?? q.options[q.suggested],
    }));
    const answerCtx = answers.map((a) => `- ${a.question}: ${a.answer}`).join("\n");
    const fullPrompt = buildResolvedPrompt(
      `${clarifying.pendingPrompt}\n\nUser preferences:\n${answerCtx}`
    );
    setClarifying(null);
    await navigateToWorkspace(fullPrompt);
  }

  function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length) {
      setAttachments((prev) => [...prev, ...files.map((f) => f.name)].slice(0, 5));
      toast.success(`${files.length} file(s) attached`);
    }
    e.target.value = "";
  }

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <HomeBackground entered={false} />
        <LiveClock />
        <CosmicLogo size={56} />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen">
      <HomeBackground entered={entered} />
      <LiveClock />

      {/* Referral bonus celebration */}
      <AnimatePresence>
        {bonus !== null && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] grid place-items-center bg-background/70 p-4 backdrop-blur-sm"
            onClick={() => setBonus(null)}
          >
            <motion.div
              initial={{ scale: 0.85, y: 16, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.85, y: 16, opacity: 0 }}
              transition={{ type: "spring", stiffness: 280, damping: 22 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border border-accent/40 bg-card/90 p-8 text-center shadow-elevated"
            >
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-cosmic text-white">
                <Gift className="h-8 w-8" />
              </div>
              <h2 className="mt-5 font-display text-2xl font-semibold">
                You got <span className="text-gradient-cosmic">+{bonus} credits!</span>
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Thanks for joining via an invite. Your friend earned {bonus} credits too. 🎉
              </p>
              <button
                onClick={() => setBonus(null)}
                className="mt-6 w-full rounded-xl bg-gradient-cosmic py-3 font-semibold text-white transition-opacity hover:opacity-90"
              >
                Start building
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="flex items-center justify-between px-4 py-4 sm:px-6 sm:py-5">
        <Link to="/"><CosmicWordmark /></Link>
        <div className="flex items-center gap-1.5 sm:gap-3">
          <button
            onClick={() => setPluginsOpen(true)}
            className="relative flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <Puzzle className="h-4 w-4" />
            <span className="hidden sm:inline">Plugins</span>
            {connectedList.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[9px] font-bold text-white">
                {connectedList.length}
              </span>
            )}
          </button>
          <Link
            to="/showcase"
            className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground sm:flex"
          >
            <LayoutGrid className="h-4 w-4" /> Showcase
          </Link>
          <UserMenu />
        </div>
      </header>

      <PluginsDialog open={pluginsOpen} onOpenChange={setPluginsOpen} connected={connected} onToggle={toggle} />

      <main className="mx-auto flex min-h-[calc(100vh-88px)] max-w-3xl flex-col items-center justify-center px-4 pb-24">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="w-full text-center"
        >
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border/60 bg-card/40 px-3 py-1 text-xs text-muted-foreground backdrop-blur">
            <Sparkles className="h-3 w-3 text-accent" /> Powered by Cosmic AI
          </div>
          <div className="mb-3 flex h-6 items-center justify-center">
            <Typewriter
              phrases={[
                "Describe it. We build it. ✨",
                "Launch a SaaS landing page in seconds…",
                "Turn your idea into a live website…",
                "Clone any site — just paste a URL…",
                "From prompt to published. Instantly.",
                "No code. Just imagination.",
              ]}
              className="font-mono text-sm text-accent"
            />
          </div>
          <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            What should we <span className="text-gradient-cosmic">build</span> today?
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-balance text-muted-foreground">
            Describe your idea and Cosmic AI will plan it, build it live, and publish it for you.
            {" "}Type <code className="rounded bg-card/60 px-1.5 py-0.5 text-xs font-mono text-accent">@</code> to mention an integration.
          </p>

          {/* ── Prompt box ── */}
          <motion.div
            animate={{
              boxShadow: focused
                ? "0 0 0 1px oklch(0.65 0.205 295 / 0.5), 0 0 40px -6px oklch(0.65 0.205 295 / 0.55)"
                : "0 0 0 1px oklch(1 0 0 / 0.08)",
            }}
            transition={{ duration: 0.25 }}
            className="mt-8 rounded-2xl bg-card/70 p-2 text-left backdrop-blur-xl"
          >
            {/* Integration chips */}
            {connectedList.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-2 pt-1.5 pb-1">
                {connectedList.map((p) => {
                  const Icon = p.icon;
                  return (
                    <motion.span
                      key={p.id}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="flex items-center gap-1 rounded-full border border-accent/30 bg-accent/10 pl-1.5 pr-1 py-0.5 text-[10px] text-accent"
                    >
                      <Icon className="h-2.5 w-2.5" />
                      {p.name}
                      <button onClick={() => toggle(p.id)} className="ml-0.5 rounded-full p-0.5 hover:bg-accent/20" aria-label={`Remove ${p.name}`}>
                        <X className="h-2 w-2" />
                      </button>
                    </motion.span>
                  );
                })}
              </div>
            )}

            {/* Attachment chips */}
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 px-2 pb-1 pt-1">
                {attachments.map((a, i) => (
                  <span key={i} className="flex items-center gap-1.5 rounded-md bg-secondary px-2 py-1 text-xs">
                    {a}
                    <button onClick={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}>
                      <X className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-end gap-2">
              <button
                onClick={() => fileRef.current?.click()}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label="Attach file"
              >
                <Plus className="h-5 w-5" />
              </button>
              <input ref={fileRef} type="file" multiple accept="image/*,.pdf,.txt,.md" className="hidden" onChange={onFiles} />

              <button
                onClick={() => setPluginsOpen(true)}
                className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label="Plugins"
              >
                <Puzzle className="h-5 w-5" />
                {connectedList.length > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-accent text-[8px] font-bold text-white">
                    {connectedList.length}
                  </span>
                )}
              </button>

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
                placeholder="Build a modern landing page… type @ to add an integration"
                className="max-h-[220px] flex-1 resize-none bg-transparent px-1 py-2.5 text-[15px] outline-none placeholder:text-muted-foreground"
                options={MENTION_OPTIONS}
              />

              <button
                onClick={() => submit()}
                disabled={!prompt.trim() || busy}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-cosmic text-white transition-all hover:scale-105 disabled:scale-100 disabled:opacity-40"
                aria-label="Send"
              >
                {analyzing ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : submitting ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <ArrowUp className="h-5 w-5" />
                )}
              </button>
            </div>

            {/* Bottom toolbar: credits + model selector */}
            <div className="flex items-center justify-between border-t border-border/30 mt-1 px-2 pb-1 pt-2">
              <div className="flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-accent" />
                {credits !== null ? (
                  <span className="text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">{credits}</span> credits
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">— credits</span>
                )}
              </div>

              <div className="relative">
                <button
                  onClick={() => setModelOpen((o) => !o)}
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <span className="font-medium">{currentModelInfo.label}</span>
                  {currentModelInfo.badge && (
                    <span className="rounded-full bg-accent/20 px-1.5 py-0.5 text-[9px] font-bold text-accent">
                      {currentModelInfo.badge}
                    </span>
                  )}
                  <ChevronDown className="h-3 w-3" />
                </button>

                <AnimatePresence>
                  {modelOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={{ duration: 0.15 }}
                      className="absolute bottom-full right-0 mb-1.5 z-50 w-56 rounded-xl border border-border/60 bg-card/95 p-1 shadow-elevated backdrop-blur-xl"
                    >
                      {MODEL_OPTIONS.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => selectModel(m.id)}
                          className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-secondary ${selectedModel === m.id ? "bg-accent/10 text-accent" : "text-foreground"}`}
                        >
                          <div>
                            <div className="flex items-center gap-1.5 font-medium">
                              {m.label}
                              {m.badge && (
                                <span className="rounded-full bg-accent/20 px-1.5 py-0.5 text-[9px] font-bold text-accent">{m.badge}</span>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground">{m.description}</div>
                          </div>
                          {selectedModel === m.id && <div className="h-1.5 w-1.5 rounded-full bg-accent" />}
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
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.28, ease: "easeOut" }}
                className="mt-3 rounded-2xl border border-border/60 bg-card/80 p-4 text-left backdrop-blur-xl"
              >
                {/* Header */}
                <div className="mb-3 flex items-start justify-between gap-3">
                  <p className="text-sm text-muted-foreground leading-relaxed">{clarifying.intro}</p>
                  <div className="flex shrink-0 gap-2">
                    <button
                      onClick={autoAnswer}
                      className="flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/20"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Auto-answer
                    </button>
                    <button
                      onClick={() => setClarifying(null)}
                      className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Questions */}
                <div className="space-y-4">
                  {clarifying.questions.map((q, qi) => (
                    <div key={qi}>
                      <p className="mb-2 text-sm font-medium text-foreground">{q.question}</p>
                      <div className="flex flex-wrap gap-2">
                        {q.options.map((opt, oi) => {
                          const selected = clarifying.answers[qi] === opt;
                          const isSuggested = oi === q.suggested && clarifying.answers[qi] === null;
                          return (
                            <button
                              key={oi}
                              onClick={() => selectAnswer(qi, opt)}
                              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-all ${
                                selected
                                  ? "border-accent bg-accent/15 text-accent"
                                  : isSuggested
                                  ? "border-border/80 bg-secondary/60 text-foreground hover:border-accent/50 hover:bg-accent/10"
                                  : "border-border/40 bg-card/60 text-muted-foreground hover:border-border/80 hover:text-foreground"
                              }`}
                            >
                              {selected && <Check className="h-3 w-3 shrink-0" />}
                              {opt}
                              {isSuggested && !selected && (
                                <span className="rounded-full bg-secondary px-1 py-0.5 text-[9px] text-muted-foreground">
                                  suggested
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Build button */}
                <div className="mt-4 flex items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">
                    {clarifying.answers.every((a) => a !== null)
                      ? "All answered — ready to build!"
                      : `${clarifying.answers.filter((a) => a !== null).length} / ${clarifying.questions.length} answered`}
                  </p>
                  <button
                    onClick={buildWithAnswers}
                    disabled={submitting}
                    className="flex items-center gap-2 rounded-xl bg-gradient-cosmic px-4 py-2 text-sm font-semibold text-white transition-all hover:scale-105 hover:opacity-90 disabled:scale-100 disabled:opacity-50"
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
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s, i) => (
                <motion.button
                  key={s}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 + i * 0.06 }}
                  onClick={() => { setPrompt(s); submit(s); }}
                  disabled={busy}
                  className="rounded-full border border-border/60 bg-card/40 px-3.5 py-1.5 text-sm text-muted-foreground backdrop-blur transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-50"
                >
                  {s}
                </motion.button>
              ))}
            </div>
          )}
        </motion.div>

        {/* Recent projects */}
        {projectsQ.data && projectsQ.data.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="mt-14 w-full"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <Clock className="h-4 w-4" /> Recent projects
              </h2>
              <Link to="/showcase" className="flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground">
                Showcase <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {projectsQ.data.slice(0, 6).map((p) => (
                <Link
                  key={p.id}
                  to="/workspace/$projectId"
                  params={{ projectId: p.id }}
                  search={{}}
                  className="group rounded-2xl border border-border/60 bg-card/50 p-4 text-left backdrop-blur transition-colors hover:border-primary/40 hover:bg-card/80"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="truncate font-medium">{p.name}</h3>
                    {p.published ? (
                      <span className="flex shrink-0 items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-medium text-accent">
                        <Globe className="h-2.5 w-2.5" /> Live
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] capitalize text-muted-foreground">
                        {p.status}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                    {p.prompt || "No description"}
                  </p>
                  <div className="mt-3 flex items-center gap-1 text-xs text-primary opacity-0 transition-opacity group-hover:opacity-100">
                    Open <ArrowRight className="h-3 w-3" />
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
