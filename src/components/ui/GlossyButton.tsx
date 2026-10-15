import * as React from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const glossyButtonVariants = cva(
  "group relative inline-flex items-center justify-center gap-2.5 font-semibold text-center select-none cursor-pointer overflow-hidden transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "text-white bg-[radial-gradient(ellipse_130%_130%_at_50%_0%,rgba(168,85,247,0.9)_0%,rgba(59,130,246,0.8)_50%,rgba(9,14,24,0.98)_100%)] border border-white/25 shadow-[0_10px_35px_-8px_rgba(168,85,247,0.55),0_0_24px_rgba(56,217,245,0.3),inset_0_1px_0_rgba(255,255,255,0.55)] hover:shadow-[0_18px_45px_-6px_rgba(168,85,247,0.75),0_0_40px_rgba(56,217,245,0.5),inset_0_1px_0_rgba(255,255,255,0.8)] hover:border-white/50 hover:scale-[1.02] active:scale-[0.97]",
        secondary:
          "text-foreground bg-white/[0.08] dark:bg-white/[0.06] backdrop-blur-2xl border border-white/20 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.3)] hover:bg-white/[0.14] hover:border-white/35 hover:shadow-[0_14px_34px_-4px_rgba(0,0,0,0.5),0_0_24px_rgba(56,217,245,0.25),inset_0_1px_0_rgba(255,255,255,0.5)] hover:scale-[1.02] active:scale-[0.97]",
        outline:
          "text-foreground bg-background/60 backdrop-blur-md border border-border/80 shadow-sm hover:border-primary/50 hover:bg-accent/30 hover:text-accent-foreground hover:shadow-[0_0_24px_color-mix(in_oklab,var(--primary)_28%,transparent)] hover:scale-[1.02] active:scale-[0.97]",
        ghost:
          "text-muted-foreground hover:text-foreground bg-transparent hover:bg-white/[0.07] border border-transparent hover:border-white/10 active:scale-[0.97]",
        hero: "text-white bg-[radial-gradient(ellipse_140%_140%_at_50%_0%,rgba(192,132,252,0.95)_0%,rgba(56,217,245,0.85)_40%,rgba(15,23,42,0.98)_100%)] border border-white/35 shadow-[0_14px_45px_-6px_rgba(168,85,247,0.65),0_0_36px_rgba(56,217,245,0.4),inset_0_1.5px_0_rgba(255,255,255,0.75)] hover:shadow-[0_22px_60px_-4px_rgba(168,85,247,0.85),0_0_55px_rgba(56,217,245,0.6),inset_0_2px_0_rgba(255,255,255,0.9)] hover:border-white/60 hover:scale-[1.03] active:scale-[0.97]",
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
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof glossyButtonVariants> {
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
      magnetic = variant === "hero",
      magneticStrength = 0.28,
      glow = true,
      shimmerBorder = variant === "primary" || variant === "hero",
      children,
      onClick,
      ...props
    },
    forwardedRef,
  ) => {
    const internalRef = React.useRef<HTMLElement | null>(null);
    const reduceMotion = useReducedMotion();
    const [ripples, setRipples] = React.useState<{ x: number; y: number; id: number }[]>([]);

    // Spring physics for magnetic pull
    const mouseX = useMotionValue(0);
    const mouseY = useMotionValue(0);
    const springX = useSpring(mouseX, { stiffness: 220, damping: 18, mass: 0.35 });
    const springY = useSpring(mouseY, { stiffness: 220, damping: 18, mass: 0.35 });

    const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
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

    const isGhost = variant === "ghost";

    const overlays = (
      <>
        {/* Top 1px specular light highlight simulating refracted glass edge */}
        {!isGhost && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/80 to-transparent opacity-85 z-20"
          />
        )}

        {/* Specular sheen sweep on hover across the button surface */}
        {!isGhost && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -translate-x-full bg-[linear-gradient(115deg,transparent_25%,rgba(255,255,255,0.45)_50%,transparent_75%)] transition-transform duration-700 ease-out group-hover:translate-x-full motion-reduce:hidden z-10"
          />
        )}

        {/* Continuous rotating conic border shimmer for primary & hero CTAs */}
        {shimmerBorder && !reduceMotion && !isGhost && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[1px] rounded-full opacity-60 mix-blend-overlay group-hover:opacity-100 transition-opacity z-10"
            style={{
              background:
                "conic-gradient(from 0deg, transparent 0deg, #c4b5fd 90deg, #38d9f5 180deg, transparent 270deg, transparent 360deg)",
              animation: "glossy-border-spin 4s linear infinite",
              mask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
              WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
              WebkitMaskComposite: "xor",
              maskComposite: "exclude",
              padding: "1.5px",
            }}
          />
        )}

        {/* Click ripple animations */}
        {ripples.map((r) => (
          <span
            key={r.id}
            aria-hidden="true"
            className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/40 animate-ping opacity-75 z-20"
            style={{ left: r.x, top: r.y }}
          />
        ))}

        {/* Ghost animated underline on hover */}
        {isGhost && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 left-4 right-4 h-px bg-primary scale-x-0 group-hover:scale-x-100 transition-transform duration-300 origin-center"
          />
        )}
      </>
    );

    const buttonClass = cn(
      glossyButtonVariants({ variant, size }),
      "hover:-translate-y-0.5",
      className,
    );

    let element: React.ReactNode;

    if (asChild && React.isValidElement(children)) {
      const child = children as React.ReactElement<{
        className?: string;
        children?: React.ReactNode;
        onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
      }>;

      const mergedRef = (node: HTMLElement | null) => {
        internalRef.current = node;
        if (typeof forwardedRef === "function") {
          forwardedRef(node as unknown as HTMLButtonElement);
        } else if (forwardedRef) {
          forwardedRef.current = node as unknown as HTMLButtonElement;
        }
      };

      element = React.cloneElement(
        child as unknown as React.ReactElement<Record<string, unknown>>,
        {
          ref: mergedRef,
          className: cn(buttonClass, child.props.className),
          onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
            handleClick(e);
            child.props.onClick?.(e);
          },
          ...props,
        },
        <>
          {overlays}
          <span className="relative z-10 inline-flex items-center justify-center gap-2 text-inherit">
            {child.props.children}
          </span>
        </>,
      );
    } else {
      element = (
        <button
          ref={(node) => {
            internalRef.current = node;
            if (typeof forwardedRef === "function") {
              forwardedRef(node);
            } else if (forwardedRef) {
              forwardedRef.current = node;
            }
          }}
          className={buttonClass}
          onClick={handleClick}
          {...props}
        >
          {overlays}
          <span className="relative z-10 inline-flex items-center justify-center gap-2 text-inherit">
            {children}
          </span>
        </button>
      );
    }

    if (magnetic && !reduceMotion) {
      return (
        <motion.div
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          style={{ x: springX, y: springY }}
          className="inline-block"
        >
          {element}
        </motion.div>
      );
    }

    return element;
  },
);

GlossyButton.displayName = "GlossyButton";
