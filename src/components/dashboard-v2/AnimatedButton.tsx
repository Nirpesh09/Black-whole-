import React, { useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { motion, useMotionValue, useSpring, useReducedMotion, AnimatePresence } from "framer-motion";
import { Loader2 } from "lucide-react";

export type AnimatedButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "accent"
  | "glow";

export type AnimatedButtonSize = "xs" | "sm" | "md" | "lg" | "icon" | "icon-sm";

export interface AnimatedButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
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

const BOUNCY_SPRING = { type: "spring", stiffness: 500, damping: 15, mass: 1 } as const;

interface Ripple {
  id: number;
  x: number;
  y: number;
}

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
    const [ripples, setRipples] = useState<Ripple[]>([]);

    const rawX = useMotionValue(0);
    const rawY = useMotionValue(0);
    const springConfig = { stiffness: 420, damping: 22, mass: 0.35 };
    const springX = useSpring(rawX, springConfig);
    const springY = useSpring(rawY, springConfig);

    const isDarkVariant = variant === "primary" || variant === "accent";

    const getShineColor = (intensity: "main" | "secondary") => {
      if (variant === "accent") return intensity === "main" ? "rgba(255,255,255,0.8)" : "rgba(255,255,255,0.95)";
      if (variant === "primary") return intensity === "main" ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.6)";
      return intensity === "main" ? "rgba(156,163,175,0.2)" : "rgba(156,163,175,0.35)";
    };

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

    const handleMouseEnter = () => setIsHovered(true);

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (disabled || loading) return;
      const rect = buttonRef.current?.getBoundingClientRect();
      if (rect) {
        setRipples((prev) => [
          ...prev,
          {
            id: Date.now(),
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          },
        ]);
      }
      onClick?.(e);
    };

    return (
      <motion.button
        ref={(node) => {
          buttonRef.current = node;
          if (typeof forwardedRef === "function") forwardedRef(node);
          else if (forwardedRef) forwardedRef.current = node;
        }}
        style={{
          x: reduceMotion ? 0 : springX,
          y: reduceMotion ? 0 : springY,
        }}
        whileTap={
          disabled || loading
            ? undefined
            : {
                scale: 0.96,
                filter: "brightness(1.1)",
                boxShadow:
                  variant === "accent"
                    ? "0 8px 30px -4px rgba(99,102,241,0.7)"
                    : undefined,
              }
        }
        whileHover={disabled || loading || reduceMotion ? undefined : { scale: 1.02 }}
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
        disabled={disabled || loading}
        className={`group relative inline-flex items-center justify-center select-none overflow-hidden transition-all duration-300 cursor-pointer disabled:cursor-not-allowed ${
          disabled ? "opacity-60" : "opacity-100"
        } ${VARIANT_STYLES[variant]} ${SIZE_STYLES[size]} ${className}`}
        {...(props as any)}
      >
        {/* Active State Ring */}
        {active && (
          <motion.div
            className="absolute pointer-events-none rounded-[inherit] ring-2 ring-indigo-500/80 ring-offset-2 ring-offset-white/0"
            style={{ inset: -2 }}
            animate={{ opacity: [0.6, 1.0, 0.6] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          />
        )}

        {/* Loading Pulse Glow */}
        {loading && (
          <motion.div
            className="absolute inset-0 bg-current blur-md pointer-events-none"
            animate={{ opacity: [0.1, 0.25, 0.1] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
          />
        )}

        {/* Disabled Pattern Overlay */}
        {disabled && !loading && (
          <div
            className="absolute inset-0 pointer-events-none opacity-[0.08]"
            style={{
              backgroundImage:
                "repeating-linear-gradient(45deg, transparent, transparent 4px, currentColor 4px, currentColor 8px)",
            }}
          />
        )}

        {/* Ripple Effect */}
        <AnimatePresence>
          {ripples.map((ripple) => (
            <motion.span
              key={ripple.id}
              className={`absolute rounded-full pointer-events-none ${
                isDarkVariant ? "bg-white/40" : "bg-indigo-500/15"
              }`}
              style={{
                left: ripple.x,
                top: ripple.y,
                width: 20,
                height: 20,
                x: "-50%",
                y: "-50%",
              }}
              initial={{ scale: 0, opacity: 1 }}
              animate={{ scale: 4, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              onAnimationComplete={() =>
                setRipples((r) => r.filter((i) => i.id !== ripple.id))
              }
            />
          ))}
        </AnimatePresence>

        {/* Shine Sweep Animation */}
        {!reduceMotion && !disabled && (
          <>
            {/* Main Sweep */}
            <motion.span
              className="pointer-events-none absolute -inset-full w-[200%] h-full transform -skew-x-12 opacity-0 group-hover:opacity-100"
              aria-hidden="true"
              initial={false}
              animate={
                isHovered
                  ? { x: ["-100%", "200%"], opacity: [0, 1, 0] }
                  : { x: "-100%", opacity: 0 }
              }
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${getShineColor(
                  "main"
                )} 50%, transparent 100%)`,
              }}
            />
            {/* Secondary Narrow Sweep */}
            <motion.span
              className="pointer-events-none absolute -inset-full w-[100%] h-full transform -skew-x-12 opacity-0 group-hover:opacity-100"
              aria-hidden="true"
              initial={false}
              animate={
                isHovered
                  ? { x: ["-200%", "300%"], opacity: [0, 1, 0] }
                  : { x: "-100%", opacity: 0 }
              }
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${getShineColor(
                  "secondary"
                )} 50%, transparent 100%)`,
              }}
            />
          </>
        )}

        {/* Content Crossfade */}
        <div className="relative z-10 flex items-center justify-center gap-1.5 w-full h-full">
          <AnimatePresence mode="popLayout" initial={false}>
            {loading ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="flex items-center gap-2"
              >
                <div className="relative flex items-center justify-center w-4 h-4">
                  <Loader2 className="absolute inset-0 text-current opacity-40 animate-[spin_1s_linear_infinite]" style={{ animationDelay: '150ms' }} />
                  <Loader2 className="absolute inset-0 text-current animate-[spin_1s_linear_infinite]" />
                </div>
                {children && <span>{children}</span>}
              </motion.div>
            ) : (
              <motion.div
                key="content"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="flex items-center justify-center gap-1.5 w-full h-full"
              >
                {icon && (
                  <motion.span
                    className="relative flex items-center justify-center"
                    animate={
                      isHovered && !disabled
                        ? { scale: 1.15, rotate: [null, -8, 0] }
                        : { scale: 1, rotate: 0 }
                    }
                    transition={BOUNCY_SPRING}
                  >
                    {variant === "accent" && isHovered && (
                      <motion.span
                        className="absolute inset-0 bg-white/50 blur-md rounded-full pointer-events-none"
                        layoutId="icon-glow"
                      />
                    )}
                    {icon}
                  </motion.span>
                )}
                {children}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.button>
    );
  }
);

AnimatedButton.displayName = "AnimatedButton";
