// ZoomParallax — a scroll-driven showcase section. A tall scroll runway pins a
// full-viewport stage; each layer scales from 1 → ~1.35 as it travels through
// its slice of the scroll, cross-fading into the next. Under
// prefers-reduced-motion the first layer renders statically.

import { useRef, type ReactNode } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";

import { cn } from "@/lib/utils";

export interface ZoomParallaxLayer {
  content: ReactNode;
  className?: string;
  /** Scale range for this layer across its slice of the scroll. */
  zoom?: [number, number];
}

interface ZoomParallaxProps {
  layers: ZoomParallaxLayer[];
  className?: string;
  /** Scroll runway length, in viewport heights. */
  height?: number;
}

function ZoomLayer({
  layer,
  index,
  total,
  progress,
}: {
  layer: ZoomParallaxLayer;
  index: number;
  total: number;
  progress: MotionValue<number>;
}) {
  const start = index / total;
  const end = (index + 1) / total;
  const [from, to] = layer.zoom ?? [1, 1.35];
  const scale = useTransform(progress, [start, end], [from, to]);
  const isLast = index === total - 1;
  // Earlier layers fade out over the last stretch of their slice; the final
  // layer settles at full opacity.
  const opacityFade = useTransform(progress, [start, end - 0.18, end], [0, 1, 0]);
  const opacityHold = useTransform(progress, [start, end], [0, 1]);
  const opacity = isLast ? opacityHold : opacityFade;
  return (
    <motion.div
      style={{ scale, opacity }}
      className={cn("absolute inset-0 flex items-center justify-center", layer.className)}
    >
      {layer.content}
    </motion.div>
  );
}

export function ZoomParallax({ layers, className, height = 3 }: ZoomParallaxProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });

  if (layers.length === 0) return null;

  return (
    <div ref={ref} className={cn("relative", className)} style={{ height: `${height * 100}vh` }}>
      {/* Decorative showcase — the captions restate content available elsewhere. */}
      <div
        aria-hidden="true"
        className="sticky top-0 flex h-screen items-center justify-center overflow-hidden"
      >
        {reduceMotion ? (
          <div className="absolute inset-0 flex items-center justify-center">
            {layers[0]?.content}
          </div>
        ) : (
          layers.map((layer, i) => (
            <ZoomLayer
              key={i}
              layer={layer}
              index={i}
              total={layers.length}
              progress={scrollYProgress}
            />
          ))
        )}
      </div>
    </div>
  );
}
