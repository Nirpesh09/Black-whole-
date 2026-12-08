import { motion, useInView, type Variants } from "motion/react";
import type { ReactNode, RefObject } from "react";

/**
 * Reveals its children when the timeline container scrolls into view.
 *
 * The animation is driven by the container ref, not by the element itself, so
 * items inside one section reveal in order: `animationNum` is handed to the
 * variants as `custom`, and the delay for each item comes from the variants
 * the caller passes in.
 */
const MOTION_TAGS = {
  div: motion.div,
  section: motion.section,
  h1: motion.h1,
  h2: motion.h2,
  h3: motion.h3,
  p: motion.p,
  span: motion.span,
} as const;

type TimelineTag = keyof typeof MOTION_TAGS;

type TimelineContentProps = {
  as?: TimelineTag;
  children: ReactNode;
  animationNum: number;
  timelineRef: RefObject<HTMLElement | null>;
  customVariants?: Variants;
  className?: string;
};

export function TimelineContent({
  as = "div",
  children,
  animationNum,
  timelineRef,
  customVariants,
  className,
}: TimelineContentProps) {
  const isInView = useInView(timelineRef, { once: true, amount: 0.15 });
  const MotionTag = MOTION_TAGS[as] ?? MOTION_TAGS.div;

  return (
    <MotionTag
      className={className}
      custom={animationNum}
      variants={customVariants}
      initial="hidden"
      animate={isInView ? "visible" : "hidden"}
    >
      {children}
    </MotionTag>
  );
}

export default TimelineContent;
