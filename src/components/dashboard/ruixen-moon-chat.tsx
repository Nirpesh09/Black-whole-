import {
  BrainCircuit,
  ChevronDown,
  CircleUserRound,
  Code2,
  FileUp,
  ImageIcon,
  Layers,
  MonitorIcon,
  Palette,
  Paperclip,
  Rocket,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ModelPicker, useModelChoice } from "@/components/agent/ModelPicker";
import { useBuildPreferences } from "@/hooks/use-build-preferences";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputProvider,
  PromptInputButton,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  usePromptInputAttachments,
  usePromptInputController,
} from "@/components/ai-elements/prompt-input";

type QuickAction = {
  icon: ReactNode;
  label: string;
  prompt: string;
};

const QUICK_ACTIONS: QuickAction[] = [
  { icon: <Code2 />, label: "Generate Code", prompt: "Build a polished, production-ready web application from my idea." },
  { icon: <Rocket />, label: "Launch App", prompt: "Create a launch-ready product website with clear calls to action and responsive design." },
  { icon: <Layers />, label: "UI Components", prompt: "Design a cohesive set of accessible UI components for my product." },
  { icon: <Palette />, label: "Theme Ideas", prompt: "Create a distinctive visual theme and apply it to a complete responsive page." },
  { icon: <CircleUserRound />, label: "User Dashboard", prompt: "Build a clear user dashboard with practical navigation, account details, and useful data views." },
  { icon: <MonitorIcon />, label: "Landing Page", prompt: "Build a high-converting responsive landing page for my product." },
  { icon: <FileUp />, label: "Upload Docs", prompt: "Turn my attached documents into a useful, well-structured web experience." },
  { icon: <ImageIcon />, label: "Image Assets", prompt: "Build a visual page around the images I attach, with a polished responsive layout." },
];

const PROMPT_REEL = [
  "Design a spatial finance dashboard with live market intelligence",
  "Build a cinematic portfolio for an award-winning architecture studio",
  "Create a collaborative product roadmap with realtime presence",
  "Launch a refined commerce experience for an independent design label",
];

export function RuixenMoonChat({
  creating,
  onSubmit,
}: {
  creating: boolean;
  onSubmit: (prompt: string) => Promise<void> | void;
}) {
  return (
    <PromptInputProvider>
      <MoonChatContent creating={creating} onSubmit={onSubmit} />
    </PromptInputProvider>
  );
}

function MoonChatContent({ creating, onSubmit }: { creating: boolean; onSubmit: (prompt: string) => Promise<void> | void }) {
  const controller = usePromptInputController();
  const attachments = usePromptInputAttachments();
  const message = controller.textInput.value;
  const { modelId, choose } = useModelChoice();
  const { mode, setMode, reasoning, setReasoning } = useBuildPreferences();
  const [promptIndex, setPromptIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setPromptIndex((current) => (current + 1) % PROMPT_REEL.length), 3600);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="relative mx-auto flex w-full max-w-5xl flex-col items-center text-center">
      <div className="command-kicker">WARP / CREATE</div>
      <h1 className="mt-6 max-w-3xl font-sans text-4xl font-semibold not-italic text-[var(--d-text)] sm:text-6xl">
        Construct what comes next.
      </h1>
      <div className="mt-5 h-7 max-w-3xl overflow-hidden px-4 text-sm sm:text-base">
        <AnimatePresence mode="wait">
          <motion.p
            key={promptIndex}
            initial={{ opacity: 0, y: 14, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -14, filter: "blur(6px)" }}
            transition={{ duration: 0.45 }}
            className="command-prompt-reel"
          >
            {PROMPT_REEL[promptIndex]}
          </motion.p>
        </AnimatePresence>
      </div>

      <PromptInput
        accept="image/*,.pdf,.txt,.md,.json,.csv"
        multiple
        maxFiles={5}
        maxFileSize={10 * 1024 * 1024}
        onSubmit={async ({ text }) => {
          const prompt = text.trim();
          if (!prompt || creating) return;
          await onSubmit(prompt);
        }}
        className="command-composer mt-9 max-w-3xl text-left"
      >
        <PromptInputTextarea
          aria-label="Describe what you want to build"
          placeholder="Type your request..."
          disabled={creating}
          className="max-h-[150px] min-h-24 px-4 py-4 text-[15px] leading-6 text-[var(--d-text)] placeholder:text-[var(--d-faint)] sm:min-h-28"
        />
        <PromptInputFooter className="flex-wrap border-t border-[var(--d-border)] px-3 py-3">
          <PromptInputTools>
            <PromptInputButton
              type="button"
              onClick={attachments.openFileDialog}
              aria-label="Attach files"
              className="text-[var(--d-muted)] hover:bg-[var(--d-panel-strong)] hover:text-[var(--d-text)]"
            >
              <Paperclip />
            </PromptInputButton>
            {attachments.files.length > 0 && (
              <span className="max-w-52 truncate text-xs text-[var(--d-muted)]">
                {attachments.files.length === 1 ? attachments.files[0]?.filename : `${attachments.files.length} files attached`}
              </span>
            )}
            <div className="flex h-8 items-center rounded-md border border-[var(--d-border)] bg-[var(--d-panel)] p-0.5">
              {(["build", "plan"] as const).map((item) => (
                <Button
                  key={item}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setMode(item)}
                  aria-pressed={mode === item}
                  className={`h-7 px-2.5 capitalize ${mode === item ? "bg-[var(--d-panel-strong)] text-[var(--d-text)]" : "text-[var(--d-faint)]"}`}
                >
                  {item}
                </Button>
              ))}
            </div>
            <ModelPicker value={modelId} onChange={choose} />
            <Select value={reasoning} onValueChange={(value) => setReasoning(value as typeof reasoning)}>
              <SelectTrigger className="h-8 w-[116px] border-[var(--d-border)] bg-[var(--d-panel)] text-xs text-[var(--d-muted)]">
                <BrainCircuit className="h-3.5 w-3.5" />
                <SelectValue />
                <ChevronDown className="hidden" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="standard">Standard</SelectItem>
                <SelectItem value="deep">Deep</SelectItem>
                <SelectItem value="expert">Expert</SelectItem>
              </SelectContent>
            </Select>
          </PromptInputTools>
          <PromptInputSubmit
            status={creating ? "submitted" : "ready"}
            disabled={creating || !message.trim()}
            className="size-9 rounded-md bg-[var(--d-text)] text-[var(--d-bg)] hover:bg-[var(--d-text)]/90"
          />
        </PromptInputFooter>
      </PromptInput>

      <div className="mt-6 flex max-w-4xl flex-wrap items-center justify-center gap-2">
        {QUICK_ACTIONS.map((action) => (
          <Button
            key={action.label}
            type="button"
            variant="outline"
            onClick={() => controller.textInput.setInput(action.prompt)}
            className="h-8 rounded-md border-[var(--d-border)] bg-[var(--d-panel)] px-3 text-[11px] text-[var(--d-muted)] shadow-none hover:border-[var(--d-border-strong)] hover:bg-[var(--d-panel-hover)] hover:text-[var(--d-text)]"
          >
            {action.icon}
            {action.label}
          </Button>
        ))}
      </div>
    </section>
  );
}