import { motion } from "framer-motion";
import { ShieldCheck, CheckCircle2 } from "lucide-react";
import { rise } from "./motion";

export function OwnershipBanner() {
  return (
    <motion.div
      variants={rise}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.6 }}
      className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl border border-amber-200/70 bg-gradient-to-r from-amber-50/60 via-amber-50/30 to-indigo-50/40 px-6 py-4.5 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700 shadow-sm border border-amber-200">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="font-display text-sm sm:text-base font-bold text-slate-900">
            You own everything you build
          </p>
          <p className="text-xs text-slate-500">
            Full source code, intellectual property, and database rights remain 100% yours.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          Zero Lock-in
        </span>
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          Export Anytime
        </span>
      </div>
    </motion.div>
  );
}
