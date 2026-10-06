import { motion } from "framer-motion";
import { ArrowUp, Sparkles } from "lucide-react";
import { AnimatedButton } from "./AnimatedButton";
import { rise, stagger } from "./motion";

export interface StudioFooterCTAProps {
  onKeepBuilding: () => void;
}

export function StudioFooterCTA({ onKeepBuilding }: StudioFooterCTAProps) {
  return (
    <motion.section
      className="flex flex-col items-center py-12 text-center"
      variants={stagger(0, 0.08)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.3 }}
      aria-labelledby="cta-heading"
    >
      <motion.div variants={rise} className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200/80 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-700 mb-3">
        <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
        Instant Deployment
      </motion.div>

      <motion.h2
        variants={rise}
        id="cta-heading"
        className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900"
      >
        Start building with
      </motion.h2>

      <motion.p
        variants={rise}
        aria-hidden="true"
        className="mt-2 select-none font-display text-3xl sm:text-5xl font-black uppercase tracking-[0.14em] text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 via-sky-600 to-indigo-700"
      >
        Black Whole Today
      </motion.p>

      <motion.div variants={rise} className="mt-7">
        <AnimatedButton
          type="button"
          variant="primary"
          size="lg"
          onClick={onKeepBuilding}
          icon={<ArrowUp className="h-4 w-4" />}
          className="shadow-[0_12px_32px_-4px_rgba(15,23,42,0.2)]"
        >
          Keep Building
        </AnimatedButton>
      </motion.div>
    </motion.section>
  );
}
