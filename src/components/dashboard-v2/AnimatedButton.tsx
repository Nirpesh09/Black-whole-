import React, { useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { motion, useMotionValue, useSpring, useReducedMotion } from "framer-motion";
import { Loader2 } from "lucide-react";

export type AnimatedButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "accent"
  | "glow";

export type AnimatedButtonSize = "xs" | "sm" | "md" | "lg" | "icon" | "icon-sm";

export interface AnimatedButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AnimatedButtonVariant;
  size?: AnimatedButtonSize;
  magnetic?: boolean;
  magneticStrength?: number;
  loading?: boolean;
  icon?: ReactNode;
  children?: ReactNode;
  active?: boolean;
}

const VARIANT_STYLES: Record<AnimatedButtonVariant, string> = {
  primary:
    "bg-slate-900 text-white hover:bg-slate-800 shadow-[0_4px_16px_-2px_rgba(15,23,42,0.18)] hover:shadow-[0_8px_24px_-4px_rgba(15,23,42,0.28)] border border-slate-800/80",
  secondary:
    "bg-white text-slate-800 hover:text-slate-950 border border-slate-200/90 hover:border-slate-300 shadow-[0_2px_8px_-1px_rgba(15,23,42,0.06)] hover:shadow-[0_6px_18px_-2px_rgba(15,23,42,0.10)]",
  outline:
    "bg-transparent text-slate-700 hover:text-slate-900 border border-slate-200 hover:border-slate-300 hover:bg-slate-50/80",
  ghost:
    "bg-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/80",
  accent:
    "bg-gradient-to-r from-indigo-600 via-indigo-500 to-sky-500 text-white shadow-[0_4px_20px_-2px_rgba(99,102,241,0.35)] hover:shadow-[0_8px_28px_-3px_rgba(99,102,241,0.5)] border border-indigo-400/30",
  glow:
    "bg-indigo-50 text-indigo-700 border border-indigo-200/80 hover:bg-indigo-100/80 hover:border-indigo-300 shadow-[0_2px_12px_rgba(99,102,241,0.12)]",
};

const SIZE_STYLES: Record<AnimatedButtonSize, string> = {
  xs: "h-7 px-2.5 text-xs rounded-full gap-1.5",
  sm: "h-8 px-3.5 text-xs font-semibold rounded-full gap-1.5",
  md: "h-10 px-4 text-sm font-semibold rounded-full gap-2",
  lg: "h-12 px-6 text-base font-semibold rounded-2xl gap-2.5",
  icon: "h-9 w-9 rounded-full p-0 flex items-center justify-center",
  "icon-sm": "h-7 w-7 rounded-full p-0 flex items-center justify-center text-xs",
};

export const AnimatedButton = React.forwardRef<HTMLButtonElement, AnimatedButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      magnetic = true,
      magneticStrength = 0.28,
      loading = false,
      icon,
      children,
      className = "",
      disabled = false,
      active = false,
      onClick,
      ...props
    },
    forwardedRef
  ) => {
    const reduceMotion = useReducedMotion();
    const buttonRef = useRef<HTMLButtonElement | null>(null);
    const [isHovered, setIsHovered] = useState(false);

    // Spring physics for magnetic pull
    const rawX = useMotionValue(0);
    const rawY = useMotionValue(0);

    const springConfig = { stiffness: 420, damping: 22, mass: 0.35 };
    const springX = useSpring(rawX, springConfig);
    const springY = useSpring(rawY, springConfig);

    const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (reduceMotion || !magnetic || disabled || loading) return;
      const el = buttonRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const deltaX = (e.clientX - centerX) * magneticStrength;
      const deltaY = (e.clientY - centerY) * magneticStrength;
      rawX.set(Math.max(-8, Math.min(8, deltaX)));
      rawY.set(Math.max(-8, Math.min(8, deltaY)));
    };

    const handleMouseLeave = () => {
      setIsHovered(false);
      rawX.set(0);
      rawY.set(0);
    };

    const handleMouseEnter = () => {
      setIsHovered(true);
    };

    return (
      <motion.button
        ref={(node) => {
          buttonRef.current = node;
          if (typeof forwardedRef === "function") {
            forwardedRef(node);
          } else if (forwardedRef) {
            forwardedRef.current = node;
          }
        }}
        style={{
          x: reduceMotion ? 0 : springX,
          y: reduceMotion ? 0 : springY,
        }}
        whileTap={disabled || loading ? undefined : { scale: 0.95 }}
        whileHover={
          disabled || loading || reduceMotion
            ? undefined
            : { scale: 1.02 }
        }
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={onClick}
        disabled={disabled || loading}
        className={`group relative inline-flex items-center justify-center select-none overflow-hidden transition-colors duration-200 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
          VARIANT_STYLES[variant]
        } ${SIZE_STYLES[size]} ${
          active ? "ring-2 ring-indigo-500/80 ring-offset-2 ring-offset-white" : ""
        } ${className}`}
        {...(props as any)}
      >
        {/* Shine Sweep Animation */}
        {!reduceMotion && !disabled && (
          <motion.span
            className="pointer-events-none absolute -inset-full w-[200%] h-full transform -skew-x-12 opacity-0 group-hover:opacity-100"
            aria-hidden="true"
            initial={false}
            animate={
              isHovered
                ? {
                    x: ["-100%", "200%"],
                    opacity: [0, 0.35, 0],
                  }
                : { x: "-100%", opacity: 0 }
            }
            transition={{
              duration: 0.9,
              ease: [0.16, 1, 0.3, 1],
            }}
            style={{
              background:
                "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.8) 50%, transparent 100%)",
            }}
          />
        )}

        {/* Content */}
        {loading ? (
          <span className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-current" />
            {children && <span>{children}</span>}
          </span>
        ) : (
          <span className="relative z-10 flex items-center justify-center gap-1.5">
            {icon && (
              <span className="transition-transform duration-200 group-hover:scale-110">
                {icon}
              </span>
            )}
            {children}
          </span>
        )}
      </motion.button>
    );
  }
);

AnimatedButton.displayName = "AnimatedButton";
