"use client";
import { animate, useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";

/**
 * Rolls a number to its new value. Used for prices, so a plan's figure
 * animates when the pricing switch flips instead of jumping.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  className = "",
  prefix = "",
  suffix = "",
}: {
  value: number;
  decimals?: number;
  className?: string;
  prefix?: string;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: false, margin: "-10% 0px" });
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (!inView || shown === value) return;
    const controls = animate(shown, value, {
      duration: 0.55,
      ease: "easeOut",
      onUpdate: (v) => setShown(v),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, inView]);

  return (
    <span ref={ref} className={className}>
      {prefix}
      {shown.toFixed(decimals)}
      {suffix}
    </span>
  );
}
