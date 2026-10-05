import { motion } from "framer-motion";
import { Blocks, Rocket, Telescope } from "lucide-react";
import { EASE, rise, stagger } from "./studio-motion";

const STEPS = [
  {
    id: "describe",
    title: "Describe",
    body: "Plain language. No prompt engineering, no templates to learn.",
    icon: Telescope,
    accent: "#38d9f5",
  },
  {
    id: "build",
    title: "Build",
    body: "A real agent plans, writes, runs and fixes the code in a live sandbox.",
    icon: Blocks,
    accent: "#a78bfa",
  },
  {
    id: "publish",
    title: "Publish",
    body: "One click to a live, shareable URL you own and can keep updating.",
    icon: Rocket,
    accent: "#d9ffb5",
  },
];

/** The three-beat explainer. Anchors the page and sets expectations. */
export function StudioPipeline() {
  return (
    <motion.section
      className="w-full"
      variants={stagger(0, 0.09)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.25 }}
      aria-label="How Black Whole works"
    >
      <div className="grid gap-3 md:grid-cols-3">
        {STEPS.map((step, index) => {
          const Icon = step.icon;
          return (
            <motion.div
              key={step.id}
              variants={rise}
              className="studio-panel studio-sheen group relative overflow-hidden p-6"
            >
              <div
                className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full opacity-0 blur-3xl transition-opacity duration-700 group-hover:opacity-100"
                style={{ background: `radial-gradient(circle, ${step.accent}44, transparent 70%)` }}
                aria-hidden="true"
              />
              <div className="flex items-center gap-3">
                <span
                  className="grid h-10 w-10 place-items-center rounded-xl border"
                  style={{
                    borderColor: `color-mix(in oklab, ${step.accent} 28%, transparent)`,
                    background: `color-mix(in oklab, ${step.accent} 10%, transparent)`,
                  }}
                >
                  <Icon
                    className="h-[18px] w-[18px]"
                    style={{ color: step.accent }}
                    aria-hidden="true"
                  />
                </span>
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#5d707a]">
                  0{index + 1}
                </span>
              </div>
              <h3 className="mt-5 font-display text-[19px] font-semibold text-[#f2f7fa]">
                {step.title}
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-[#7f939d]">{step.body}</p>

              {/* Connector: a hairline that lights up between the beats. */}
              {index < STEPS.length - 1 && (
                <motion.span
                  className="absolute right-0 top-1/2 hidden h-px w-6 origin-left bg-gradient-to-r from-[rgba(56,217,245,0.5)] to-transparent md:block"
                  initial={{ scaleX: 0, opacity: 0 }}
                  whileInView={{ scaleX: 1, opacity: 1 }}
                  viewport={{ once: true, amount: 0.5 }}
                  transition={{ duration: 0.8, ease: EASE, delay: 0.3 }}
                  aria-hidden="true"
                />
              )}
            </motion.div>
          );
        })}
      </div>
    </motion.section>
  );
}
