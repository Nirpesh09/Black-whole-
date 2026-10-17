import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

// Aceternity "Card Spotlight": a mouse-following radial spotlight inside a card.
export function SpotlightCard({
  children,
  className,
  spotlight = "rgba(56, 217, 245, 0.12)",
  as: Tag = "div",
}: {
  children: React.ReactNode;
  className?: string;
  spotlight?: string;
  as?: "div" | "section" | "article";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: -400, y: -400, o: 0 });

  return (
    <Tag
      ref={ref as never}
      onMouseMove={(e) => {
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        setPos({ x: e.clientX - r.left, y: e.clientY - r.top, o: 1 });
      }}
      onMouseLeave={() => setPos((p) => ({ ...p, o: 0 }))}
      className={cn(
        "relative overflow-hidden rounded-2xl border border-white/10 bg-card/60 transition-opacity",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: pos.o,
          background: `radial-gradient(340px circle at ${pos.x}px ${pos.y}px, ${spotlight}, transparent 65%)`,
        }}
      />
      {children}
    </Tag>
  );
}
