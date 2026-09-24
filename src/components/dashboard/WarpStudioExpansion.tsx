import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Bot, Eye, Rocket, Sparkles } from "lucide-react";
import { BlackHole } from "@/components/ui/black-hole";

const STUDIO_DETAILS = [
  { icon: Sparkles, label: "Plan", detail: "Turn an idea into an inspectable build path." },
  { icon: Bot, label: "Build", detail: "Watch research, edits, and checks happen live." },
  { icon: Eye, label: "Review", detail: "Inspect the real preview before anything ships." },
  { icon: Rocket, label: "Publish", detail: "Move from prompt to a live site in one studio." },
] as const;

export function WarpStudioExpansion() {
  const stageRef = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start end", "end end"],
  });
  const sceneScale = useTransform(scrollYProgress, [0, 0.42, 1], reducedMotion ? [1, 1, 1] : [0.72, 0.9, 1]);
  const sceneRadius = useTransform(scrollYProgress, [0, 0.32, 0.78], ["18%", "58%", "100%"]);
  const titleOpacity = useTransform(scrollYProgress, [0.48, 0.72], [0, 1]);
  const titleY = useTransform(scrollYProgress, [0.48, 0.78], reducedMotion ? [0, 0] : [40, 0]);
  const detailsOpacity = useTransform(scrollYProgress, [0.7, 0.91], [0, 1]);

  return (
    <section ref={stageRef} className="relative left-1/2 mt-16 h-[220vh] w-screen -translate-x-1/2" aria-labelledby="warp-studio-finale">
      <div className="sticky top-0 h-[100dvh] min-h-[640px] overflow-hidden border-y border-border bg-background">
        <motion.div
          className="absolute inset-0 overflow-hidden"
          style={{ scale: sceneScale, borderRadius: sceneRadius }}
        >
          <BlackHole variant="finale" progress={scrollYProgress} className="absolute inset-0" />
          <div className="studio-grid pointer-events-none absolute inset-0 opacity-30" />
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,var(--background),transparent_22%,transparent_72%,var(--background))]" />
        </motion.div>

        <motion.div
          className="relative z-10 mx-auto flex h-full max-w-6xl flex-col items-center justify-end px-5 pb-16 text-center sm:px-8 sm:pb-20"
          style={{ opacity: titleOpacity, y: titleY }}
        >
          <p className="text-xs font-semibold uppercase text-primary">From thought to shipped</p>
          <h2 id="warp-studio-finale" className="mt-3 font-display text-4xl font-bold sm:text-6xl lg:text-7xl">
            Warp Studio
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-7 text-muted-foreground sm:text-base">
            One continuous space to reason, build, inspect, and publish.
          </p>
          <motion.ul
            className="mt-8 grid w-full max-w-4xl grid-cols-2 gap-x-5 gap-y-5 border-y border-border bg-background/75 px-4 py-5 text-left backdrop-blur-xl lg:grid-cols-4"
            style={{ opacity: detailsOpacity }}
          >
            {STUDIO_DETAILS.map(({ icon: Icon, label, detail }) => (
              <li key={label} className="min-w-0">
                <div className="flex items-center gap-2 text-primary">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-semibold uppercase">{label}</span>
                </div>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{detail}</p>
              </li>
            ))}
          </motion.ul>
        </motion.div>
      </div>
    </section>
  );
}