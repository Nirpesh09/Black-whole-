import * as React from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const glossyButtonVariants = cva(
  "group relative inline-flex items-center justify-center gap-2.5 font-semibold text-center select-none cursor-pointer overflow-hidden transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground border border-primary bw-glossy-btn bw-glossy-default hover:bg-primary/90 active:scale-[0.98]",
        secondary: "bg-secondary text-secondary-foreground border border-border bw-glossy-btn bw-glossy-secondary hover:bg-secondary/80 active:scale-[0.98]",
        outline: "bg-background text-foreground border border-border bw-glossy-btn bw-glossy-outline hover:bg-accent active:scale-[0.98]",
        ghost: "text-muted-foreground bg-transparent hover:text-foreground hover:bg-accent border border-transparent active:scale-[0.98]",
        hero: "bg-primary text-primary-foreground border border-primary bw-glossy-btn bw-glossy-default hover:bg-primary/90 active:scale-[0.98]",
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
      shimmerBorder = false,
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
            className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-[image:var(--button-sheen)] opacity-85 z-20"
          />
        )}

        {/* Specular sheen sweep on hover across the button surface */}
        {!isGhost && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -translate-x-full bg-[image:var(--button-sheen)] transition-transform duration-700 ease-out group-hover:translate-x-full motion-reduce:hidden z-10"
          />
        )}

        {/* Continuous rotating conic border shimmer for primary & hero CTAs */}
        {shimmerBorder && !reduceMotion && !isGhost && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[1px] rounded-full opacity-60 mix-blend-overlay group-hover:opacity-100 transition-opacity z-10"
            style={{
              background:
                "conic-gradient(from 0deg, transparent, var(--button-highlight), transparent)",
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
            className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground/40 animate-ping opacity-75 z-20"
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
