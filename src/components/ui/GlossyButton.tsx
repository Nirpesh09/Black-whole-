import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const glossyButtonVariants = cva(
  "group relative inline-flex items-center justify-center gap-2.5 font-semibold transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer overflow-hidden",
  {
    variants: {
      variant: {
        primary:
          "text-white bg-[radial-gradient(ellipse_120%_120%_at_50%_0%,rgba(168,85,247,0.85)_0%,rgba(59,130,246,0.75)_50%,rgba(15,23,42,0.95)_100%)] shadow-[0_10px_30px_-8px_rgba(168,85,247,0.5),0_0_24px_rgba(56,217,245,0.25),inset_0_1px_0_rgba(255,255,255,0.45)] border border-white/25 hover:shadow-[0_16px_40px_-6px_rgba(168,85,247,0.7),0_0_36px_rgba(56,217,245,0.45),inset_0_1px_0_rgba(255,255,255,0.65)] hover:border-white/40",
        secondary:
          "text-foreground bg-white/10 dark:bg-white/[0.08] backdrop-blur-xl border border-white/20 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.25)] hover:bg-white/18 hover:border-white/35 hover:shadow-[0_12px_32px_-4px_rgba(0,0,0,0.4),0_0_20px_rgba(56,217,245,0.2),inset_0_1px_0_rgba(255,255,255,0.4)]",
        ghost:
          "text-muted-foreground hover:text-foreground bg-transparent hover:bg-white/[0.06] border border-transparent hover:border-white/10",
        outline:
          "text-foreground bg-background/60 backdrop-blur-md border border-border/80 shadow-sm hover:border-primary/50 hover:bg-accent/40 hover:text-accent-foreground hover:shadow-[0_0_20px_color-mix(in_oklab,var(--primary)_25%,transparent)]",
      },
      size: {
        sm: "h-8 px-3.5 text-xs rounded-full",
        md: "h-10 px-5 text-sm rounded-full",
        lg: "h-12 px-7 text-base rounded-full",
        hero: "h-13 px-8 text-base tracking-wide rounded-full font-bold",
        icon: "h-9 w-9 rounded-full p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface GlossyButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof glossyButtonVariants> {
  asChild?: boolean;
  magnetic?: boolean;
  magneticStrength?: number;
  glow?: boolean;
  shimmerBorder?: boolean;
}

export const GlossyButton = React.forwardRef<HTMLButtonElement, GlossyButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      asChild = false,
      magnetic = false,
      magneticStrength = 0.28,
      glow = true,
      shimmerBorder = variant === "primary",
      children,
      onClick,
      ...props
    },
    forwardedRef,
  ) => {
    const internalRef = React.useRef<HTMLButtonElement>(null);
    const reduceMotion = useReducedMotion();
    const [ripples, setRipples] = React.useState<{ x: number; y: number; id: number }[]>([]);

    // Spring physics for magnetic pull
    const mouseX = useMotionValue(0);
    const mouseY = useMotionValue(0);
    const springX = useSpring(mouseX, { stiffness: 240, damping: 16, mass: 0.35 });
    const springY = useSpring(mouseY, { stiffness: 240, damping: 16, mass: 0.35 });

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!magnetic || reduceMotion || e.pointerType === "touch") return;
      const el = internalRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      mouseX.set((e.clientX - cx) * magneticStrength);
      mouseY.set((e.clientY - cy) * magneticStrength);
    };

    const handlePointerLeave = () => {
      if (!magnetic || reduceMotion) return;
      mouseX.set(0);
      mouseY.set(0);
    };

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!reduceMotion && internalRef.current) {
        const rect = internalRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const id = Date.now();
        setRipples((prev) => [...prev.slice(-3), { x, y, id }]);
        window.setTimeout(() => {
          setRipples((prev) => prev.filter((r) => r.id !== id));
        }, 650);
      }
      onClick?.(e);
    };

    // If asChild is true, Slot is used so child Link or anchor is rendered directly
    const Comp = asChild ? Slot : "button";

    const buttonContent = (
      <Comp
        ref={(node) => {
          // Sync internalRef and forwardedRef
          (internalRef as React.MutableRefObject<HTMLButtonElement | null>).current = node;
          if (typeof forwardedRef === "function") {
            forwardedRef(node);
          } else if (forwardedRef) {
            forwardedRef.current = node;
          }
        }}
        className={cn(
          glossyButtonVariants({ variant, size }),
          // Snappy physical press and hover lift transitions
          "transform transition-transform active:scale-[0.97] hover:-translate-y-0.5",
          className,
        )}
        onClick={handleClick}
        {...props}
      >
        {/* Top 1px specular light highlight */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/60 to-transparent opacity-80"
        />

        {/* Specular sheen sweep on hover */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full bg-[linear-gradient(115deg,transparent_25%,rgba(255,255,255,0.45)_50%,transparent_75%)] transition-transform duration-700 ease-out group-hover:translate-x-full motion-reduce:hidden"
        />

        {/* Continuous rotating conic border shimmer for primary buttons */}
        {shimmerBorder && !reduceMotion && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[1px] rounded-full opacity-60 mix-blend-overlay group-hover:opacity-100 transition-opacity"
            style={{
              background:
                "conic-gradient(from 0deg, transparent 0deg, #c4b5fd 90deg, #38d9f5 180deg, transparent 270deg, transparent 360deg)",
              animation: "glossy-border-spin 4s linear infinite",
              mask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
              WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
              WebkitMaskComposite: "xor",
              maskComposite: "exclude",
              padding: "1px",
            }}
          />
        )}

        {/* Click ripple animations */}
        {ripples.map((r) => (
          <span
            key={r.id}
            aria-hidden="true"
            className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/40 animate-ping opacity-75"
            style={{ left: r.x, top: r.y }}
          />
        ))}

        {/* Content wrapper */}
        <span className="relative z-10 inline-flex items-center justify-center gap-2 text-inherit">
          {children}
        </span>
      </Comp>
    );

    if (magnetic && !reduceMotion) {
      return (
        <motion.div
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          style={{ x: springX, y: springY }}
          className="inline-block"
        >
          {buttonContent}
        </motion.div>
      );
    }

    return buttonContent;
  },
);

GlossyButton.displayName = "GlossyButton";
