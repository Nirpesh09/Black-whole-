import { motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Loader2, Paperclip, Plug } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export function PromptComposer({
  onSubmit,
  creating,
}: {
  onSubmit: (prompt: string) => void;
  creating: boolean;
}) {
  const reduce = useReducedMotion();
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  function submit() {
    const prompt = value.trim();
    if (!prompt || creating) return;
    onSubmit(prompt);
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
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="relative mx-auto max-w-3xl"
      >
        {!reduce && focused && (
          <motion.div
            aria-hidden="true"
            className="absolute -inset-px rounded-2xl bg-dash-blue/50 opacity-70 blur-md"
            animate={{ opacity: 0.8 }}
            transition={{ duration: 0.4 }}
          />
        )}
        <div
          className="relative rounded-2xl border border-foreground/15 bg-black p-2.5 shadow-2xl"
        >
          <textarea
            ref={ref}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            rows={4}
            placeholder="What do you want to build?"
            className="w-full resize-none bg-transparent px-3.5 py-3 text-[15px] leading-6 text-white outline-none placeholder:text-white/40"
          />

          <div className="flex flex-wrap items-center gap-2 px-2 pb-1 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="grid h-9 w-9 place-items-center rounded-xl transition hover:bg-white/[0.06]"
              aria-label="Attach a file"
            >
              <Paperclip className="h-4 w-4" />
            </Button>

            <a
              href="/settings"
              className="flex h-9 items-center gap-1.5 rounded-xl border border-white/15 px-3 text-[12px] font-semibold text-white/70 transition hover:bg-white/[0.06] hover:text-white"
            >
              <Plug className="h-3.5 w-3.5" /> Connect your own
            </a>

            <div className="ml-auto flex items-center gap-2">
              <span className="hidden text-[11px] text-white/40 sm:inline">
                {value.trim().length > 0 ? `${value.trim().length} chars` : "⏎ to build · ⇧⏎ new line"}
              </span>
              <Button
                type="button"
                onClick={submit}
                disabled={!value.trim() || creating}
                size="icon"
                className="grid h-10 w-10 place-items-center rounded-xl bg-dash-blue text-primary-foreground transition hover:-translate-y-0.5 hover:bg-dash-blue/90 disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Build project"
              >
                {creating ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
              </Button>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
