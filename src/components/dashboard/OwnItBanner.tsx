import { motion } from "framer-motion";
import { ShieldCheck } from "lucide-react";
import { rise } from "./studio-motion";

/** The ownership promise — gold shield, one line, nothing else. */
export function OwnItBanner() {
  return (
    <motion.div
      variants={rise}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.6 }}
      className="flex items-center justify-center gap-2.5 border-y border-white/[0.05] py-6"
    >
      <ShieldCheck className="h-4 w-4 text-[#ffc46b]" aria-hidden="true" />
      <p className="text-[13.5px] font-medium text-[#d9c9a8]">
        You own everything you build. The IP is yours.
      </p>
    </motion.div>
  );
}
