import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Code2, Image, LayoutDashboard, Paperclip, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputProvider,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  usePromptInputController,
} from "@/components/ai-elements/prompt-input";

const examples = [
  "Build a launch-ready website for a new software product",
  "Redesign my portfolio with an editorial visual system",
  "Create a customer dashboard with clear data views",
  "Turn my product brief into a polished online store",
];

const starters = [
  { icon: LayoutDashboard, label: "Dashboard", prompt: "Build a professional customer dashboard for " },
  { icon: Store, label: "Store", prompt: "Create a refined online store for " },
  { icon: Code2, label: "Web app", prompt: "Build a production-ready web app for " },
  { icon: Image, label: "Portfolio", prompt: "Design an editorial portfolio for " },
];

export function StudioPrompt({ creating, onSubmit }: { creating: boolean; onSubmit: (prompt: string) => Promise<void> | void }) {
  return (
    <PromptInputProvider>
      <StudioPromptInner creating={creating} onSubmit={onSubmit} />
    </PromptInputProvider>
  );
}

function StudioPromptInner({ creating, onSubmit }: { creating: boolean; onSubmit: (prompt: string) => Promise<void> | void }) {
  const controller = usePromptInputController();
  const [example, setExample] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setExample((current) => (current + 1) % examples.length), 3600);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="mx-auto w-full max-w-4xl pt-12 text-center sm:pt-20">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Warp Studio</p>
      <h1 className="mt-4 font-display text-4xl font-semibold text-foreground sm:text-6xl">What will you build?</h1>
      <div className="mx-auto mt-4 h-7 max-w-2xl overflow-hidden px-4 text-sm text-muted-foreground sm:text-base">
        <AnimatePresence mode="wait">
          <motion.p
            key={example}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
          >
            {examples[example]}
          </motion.p>
        </AnimatePresence>
      </div>

      <PromptInput
        onSubmit={async ({ text }) => {
          const prompt = text.trim();
          if (!prompt || creating) return;
          await onSubmit(prompt);
        }}
        className="mx-auto mt-8 max-w-3xl rounded-lg border border-border bg-card text-left shadow-[0_18px_60px_-34px_oklch(0.32_0.08_258_/_0.35)]"
      >
        <PromptInputTextarea
          autoFocus
          aria-label="Describe what you want to build"
          placeholder="Describe the product, audience, and look you want…"
          disabled={creating}
          className="min-h-28 max-h-48 px-4 py-4 text-[15px] leading-6"
        />
        <PromptInputFooter className="border-t border-border px-3 py-2.5">
          <PromptInputTools>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Paperclip className="h-3.5 w-3.5" /> Add details in your prompt
            </span>
          </PromptInputTools>
          <PromptInputSubmit
            status={creating ? "submitted" : "ready"}
            disabled={creating || !controller.textInput.value.trim()}
            className="size-9 rounded-md"
          >
            <ArrowUp className="h-4 w-4" />
          </PromptInputSubmit>
        </PromptInputFooter>
      </PromptInput>

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {starters.map(({ icon: Icon, label, prompt }) => (
          <Button key={label} type="button" variant="outline" size="sm" onClick={() => controller.textInput.setInput(prompt)}>
            <Icon className="h-3.5 w-3.5" /> {label}
          </Button>
        ))}
      </div>
    </section>
  );
}