"use client";
import { motion, useInView, type Variants } from "motion/react";
import { useRef, type ReactNode, type RefObject } from "react";

/**
 * Reveals its children once the timeline container enters the viewport.
 * `animationNum` staggers each child so a section cascades instead of
 * snapping in all at once.
 */
export function TimelineContent({
  as = "div",
  animationNum = 0,
  timelineRef,
  customVariants,
  className = "",
  children,
}: {
  as?: "div" | "h2" | "h3" | "p" | "span";
  animationNum?: number;
  timelineRef?: RefObject<HTMLElement | null>;
  customVariants?: Variants;
  className?: string;
  children: ReactNode;
}) {
  const localRef = useRef<HTMLDivElement>(null);
  const inView = useInView(timelineRef ?? localRef, { once: true, margin: "-12% 0px" });
  const MotionTag = motion[as];
  return (
    <MotionTag
      custom={animationNum}
      initial="hidden"
      animate={inView ? "visible" : "hidden"}
      variants={customVariants}
      className={className}
    >
      {children}
    </MotionTag>
  );
}
