import { motion } from "framer-motion";
import { ArrowUp } from "lucide-react";
import { rise, stagger } from "./studio-motion";

export type DotMatrixCTAProps = {
  onKeepBuilding: () => void;
};

/**
 * The closing call: a dot-matrix "BLACK WHOLE TODAY" line (pure CSS — a dot
 * pattern clipped into the glyphs) and one white pill that carries you
 * straight back to the composer.
 */
export function DotMatrixCTA({ onKeepBuilding }: DotMatrixCTAProps) {
  return (
    <motion.section
      className="flex flex-col items-center pb-4 pt-16 text-center"
      variants={stagger(0, 0.09)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.3 }}
      aria-labelledby="cta-heading"
    >
      <motion.h2
        variants={rise}
        id="cta-heading"
        className="font-display text-[26px] font-bold tracking-tight text-[#f2f7fa] sm:text-[34px]"
      >
        Start building with
      </motion.h2>
      <motion.p
        variants={rise}
        aria-hidden="true"
        className="studio-dotmatrix mt-2 select-none font-display text-[26px] font-black uppercase leading-none tracking-[0.14em] sm:text-[34px]"
      >
        Black Whole Today
      </motion.p>
      <motion.button
        variants={rise}
        type="button"
        onClick={onKeepBuilding}
        className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#f2f7fa] px-6 py-3 text-[13.5px] font-bold text-[#0a0c10] shadow-[0_8px_30px_-8px_rgba(242,247,250,0.35)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_38px_-8px_rgba(242,247,250,0.45)]"
      >
        <ArrowUp className="h-4 w-4" aria-hidden="true" />
        Keep Building
      </motion.button>
    </motion.section>
  );
}
