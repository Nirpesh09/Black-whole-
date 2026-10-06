import { motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Sparkles } from "lucide-react";
import { AnimatedButton } from "./AnimatedButton";
import { rise, stagger } from "./motion";

export interface StudioFooterCTAProps {
  onKeepBuilding: () => void;
}

const particles = Array.from({ length: 7 }).map((_, i) => ({
  id: i,
  size: Math.random() * 6 + 4,
  left: `${15 + Math.random() * 70}%`,
  top: `${10 + Math.random() * 80}%`,
  color: ["bg-indigo-400", "bg-sky-400", "bg-purple-400"][i % 3],
  delay: Math.random() * 2,
  duration: Math.random() * 3 + 4,
}));

const textWords = ["Start", "building", "with"];

export function StudioFooterCTA({ onKeepBuilding }: StudioFooterCTAProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.section
      className="relative flex flex-col items-center py-12 text-center overflow-hidden"
      variants={stagger(0, 0.08)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.3 }}
      aria-labelledby="cta-heading"
    >
      {/* Floating Particles Background */}
      <div className="absolute inset-0 pointer-events-none -z-10">
        {particles.map((p) => (
          <motion.div
            key={p.id}
            className={`absolute rounded-full ${p.color}`}
            style={{
              width: p.size,
              height: p.size,
              left: p.left,
              top: p.top,
              opacity: 0.2,
            }}
            animate={
              shouldReduceMotion
                ? {}
                : {
                    y: [0, -15, 0],
                    rotate: [0, 90, 0],
                  }
            }
            transition={{
              duration: p.duration,
              repeat: Infinity,
              ease: "easeInOut",
              delay: p.delay,
            }}
          />
        ))}
      </div>

      {/* Top Decorative Line */}
      <motion.div
        initial={shouldReduceMotion ? { opacity: 1, width: "100%" } : { opacity: 0, width: "0%" }}
        whileInView={{ opacity: 1, width: "100%" }}
        viewport={{ once: true }}
        transition={{ duration: 1.2, ease: "easeOut" }}
        className="h-[1px] bg-gradient-to-r from-transparent via-indigo-200 to-transparent max-w-sm w-full mx-auto mb-8"
      />

      <motion.div
        variants={rise}
        className="relative overflow-hidden inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200/80 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-700 mb-3"
      >
        <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
        Instant Deployment
        {/* Badge Sparkle */}
        <motion.div
          initial={shouldReduceMotion ? {} : { x: "-100%" }}
          whileInView={shouldReduceMotion ? {} : { x: "200%" }}
          viewport={{ once: true }}
          transition={{ delay: 0.6, duration: 1.2, ease: "easeInOut" }}
          className="absolute inset-0 z-10 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent skew-x-12"
        />
      </motion.div>

      <motion.h2
        id="cta-heading"
        className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 flex gap-[0.25em]"
      >
        {textWords.map((word, idx) => (
          <motion.span
            key={idx}
            initial={shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: idx * 0.1, duration: 0.5, ease: "easeOut" }}
          >
            {word}
          </motion.span>
        ))}
      </motion.h2>

      <motion.p
        initial={shouldReduceMotion ? { opacity: 1, scale: 1, filter: "blur(0px)" } : { opacity: 0, scale: 0.95, filter: "blur(4px)" }}
        whileInView={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
        viewport={{ once: true }}
        transition={{ delay: 0.3, duration: 0.6, ease: "easeOut" }}
        animate={
          shouldReduceMotion
            ? {}
            : {
                backgroundPosition: ["0% center", "100% center", "0% center"],
                transition: { duration: 4, repeat: Infinity, ease: "linear" },
              }
        }
        style={{ backgroundSize: "200% auto" }}
        className="mt-2 select-none font-display text-3xl sm:text-5xl font-black uppercase tracking-[0.14em] text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 via-sky-500 to-indigo-600"
      >
        Black Whole Today
      </motion.p>

      <motion.div variants={rise} className="mt-8 relative group z-10">
        <motion.div
          whileHover="hover"
          initial="initial"
          className="relative inline-block"
        >
          {/* Rotating Gradient Border / Glow */}
          <div className="absolute -inset-[2px] rounded-full bg-gradient-to-r from-indigo-500 via-sky-400 to-indigo-500 opacity-0 group-hover:opacity-100 blur-sm transition-opacity duration-500" />
          <motion.div 
            animate={{ rotate: 360 }} 
            transition={{ repeat: Infinity, duration: 4, ease: "linear" }}
            className="absolute -inset-[3px] rounded-full bg-[conic-gradient(from_0deg,transparent_0_340deg,rgba(99,102,241,0.5)_360deg)] opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" 
          />

          {/* Light particles on hover */}
          {[...Array(4)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute top-1/2 left-1/2 w-1.5 h-1.5 bg-indigo-300 rounded-full opacity-0 pointer-events-none z-20"
              variants={shouldReduceMotion ? {} : {
                hover: {
                  y: [-10, -40],
                  x: (Math.random() - 0.5) * 40,
                  opacity: [0, 0.8, 0],
                  scale: [1, 0.5],
                  transition: {
                    duration: 1.2,
                    repeat: Infinity,
                    delay: i * 0.25,
                    ease: "easeOut"
                  }
                }
              }}
            />
          ))}

          <AnimatedButton
            type="button"
            variant="primary"
            size="lg"
            onClick={onKeepBuilding}
            icon={
              <motion.div
                variants={shouldReduceMotion ? {} : { hover: { y: -2 } }}
                transition={{ duration: 0.2 }}
              >
                <ArrowUp className="h-4 w-4" />
              </motion.div>
            }
            className="relative shadow-[0_12px_32px_-4px_rgba(15,23,42,0.2)] group-hover:shadow-[0_12px_40px_-4px_rgba(99,102,241,0.4)] transition-shadow duration-300 bg-white dark:bg-slate-900"
          >
            Keep Building
          </AnimatedButton>
        </motion.div>
      </motion.div>

      {/* Bottom Decorative Line */}
      <motion.div
        initial={shouldReduceMotion ? { opacity: 1, width: "100%" } : { opacity: 0, width: "0%" }}
        whileInView={{ opacity: 1, width: "100%" }}
        viewport={{ once: true }}
        transition={{ delay: 0.2, duration: 1.2, ease: "easeOut" }}
        className="h-[1px] bg-gradient-to-r from-transparent via-indigo-200 to-transparent max-w-sm w-full mx-auto mt-8"
      />
    </motion.section>
  );
}
