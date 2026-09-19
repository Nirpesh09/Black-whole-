import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowUp, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { createProject } from "@/lib/projects.functions";
import { D } from "./theme";

const IDEAS = [
  "A portfolio for a freelance photographer",
  "Landing page for a meditation app",
  "Menu site for a ramen shop",
  "Waitlist page for an AI startup",
];

export function QuickCreate() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const create = useServerFn(createProject);
  const [prompt, setPrompt] = useState("");
  const [focused, setFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function submit(text = prompt) {
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      const project = await create({ data: { prompt: trimmed } });
      qc.invalidateQueries({ queryKey: ["projects"] });
      navigate({ to: "/workspace/$projectId", params: { projectId: project.id }, search: { fresh: true } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start project");
      setSubmitting(false);
    }
  }

  return (
    <div className="relative">
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-2xl"
        animate={{ opacity: focused ? 1 : 0 }}
        style={{
          background: `linear-gradient(120deg, ${D.orange}, ${D.violet}, ${D.sky}, ${D.orange})`,
          backgroundSize: "300% 300%",
          filter: "blur(10px)",
        }}
        transition={{ duration: 0.3 }}
      />
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-2xl"
        animate={{ backgroundPosition: ["0% 50%", "100% 50%", "0% 50%"], opacity: focused ? 0.9 : 0.35 }}
        transition={{ backgroundPosition: { duration: 8, repeat: Infinity, ease: "linear" }, opacity: { duration: 0.3 } }}
        style={{
          background: `linear-gradient(120deg, ${D.orange}, ${D.violet}, ${D.sky}, ${D.orange})`,
          backgroundSize: "300% 300%",
        }}
      />

      <div className="relative rounded-2xl p-4 sm:p-5" style={{ background: "#14110E" }}>
        <label htmlFor="quick-prompt" className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em]" style={{ color: D.faint }}>
          <Sparkles className="h-3.5 w-3.5" style={{ color: D.orange }} /> Start something new
        </label>
        <div className="flex items-end gap-3">
          <textarea
            id="quick-prompt"
            rows={2}
            value={prompt}
            placeholder="Describe the site you want to build…"
            onChange={(e) => setPrompt(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                e.preventDefault();
                submit();
              }
            }}
            className="w-full resize-none bg-transparent text-[15px] leading-relaxed outline-none placeholder:text-white/35"
            style={{ color: D.text }}
          />
          <motion.button
            type="button"
            onClick={() => submit()}
            disabled={!prompt.trim() || submitting}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            aria-label="Build project"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white disabled:cursor-not-allowed disabled:opacity-40"
            style={{ background: D.orange, boxShadow: "0 8px 24px -6px rgba(242,91,42,0.6)" }}
          >
            {submitting ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <ArrowUp className="h-4.5 w-4.5" />}
          </motion.button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {IDEAS.map((idea) => (
            <motion.button
              key={idea}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => submit(idea)}
              disabled={submitting}
              className="rounded-full border px-3 py-1 text-[12px] transition-colors hover:border-white/30 hover:text-white"
              style={{ borderColor: D.border, color: D.muted }}
            >
              {idea}
            </motion.button>
          ))}
        </div>
      </div>
    </div>
  );
}
