import {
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
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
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

  return (
    <section className="relative mx-auto flex w-full max-w-5xl flex-col items-center text-center">
      <div className="moon-mark" aria-hidden="true">
        <span />
      </div>
      <h1 className="mt-7 font-sans text-4xl font-semibold not-italic text-[var(--d-text)] sm:text-5xl">
        Warp AI
      </h1>
      <p className="mt-3 text-sm text-[var(--d-muted)] sm:text-base">
        Build something remarkable. Start with a request below.
      </p>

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
        className="moon-composer mt-9 max-w-3xl text-left"
      >
        <PromptInputTextarea
          aria-label="Describe what you want to build"
          placeholder="Type your request..."
          disabled={creating}
          className="max-h-[150px] min-h-24 px-4 py-4 text-[15px] leading-6 text-[var(--d-text)] placeholder:text-[var(--d-faint)] sm:min-h-28"
        />
        <PromptInputFooter className="border-t border-[var(--d-border)] px-3 py-3">
          <PromptInputTools>
            <PromptInputButton
              type="button"
              tooltip="Attach files"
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
          </PromptInputTools>
          <PromptInputSubmit
            status={creating ? "submitted" : "ready"}
            disabled={creating || !message.trim()}
            className="size-9 rounded-md bg-[var(--d-text)] text-[var(--d-bg)] hover:bg-[var(--d-text)]/90"
          />
        </PromptInputFooter>
      </PromptInput>

      <div className="mt-6 flex max-w-4xl flex-wrap items-center justify-center gap-2.5">
        {QUICK_ACTIONS.map((action) => (
          <Button
            key={action.label}
            type="button"
            variant="outline"
            onClick={() => controller.textInput.setInput(action.prompt)}
            className="h-9 rounded-full border-[var(--d-border)] bg-[var(--d-panel)] px-3 text-xs text-[var(--d-muted)] shadow-none hover:border-[var(--d-border-strong)] hover:bg-[var(--d-panel-hover)] hover:text-[var(--d-text)]"
          >
            {action.icon}
            {action.label}
          </Button>
        ))}
      </div>
    </section>
  );
}