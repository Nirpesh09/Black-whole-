import { motion, useReducedMotion } from "framer-motion";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "ring";
type Size = "sm" | "md" | "lg" | "icon";

const variantStyles: Record<Variant, string> = {
  primary:
    "bg-indigo-500 text-white shadow-[0_0_20px_rgba(99,102,241,0.35)] hover:shadow-[0_0_28px_rgba(99,102,241,0.5)]",
  secondary:
    "bg-white/10 text-white border border-white/15 hover:bg-white/15",
  ghost: "text-zinc-300 hover:text-white hover:bg-white/10",
  danger:
    "bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25",
  ring: "bg-white text-black hover:bg-zinc-200",
};

const sizeStyles: Record<Size, string> = {
  sm: "px-3 py-1.5 text-xs rounded-lg gap-1.5",
  md: "px-4 py-2.5 text-sm rounded-xl gap-2",
  lg: "px-6 py-3.5 text-base rounded-2xl gap-2.5",
  icon: "p-2.5 rounded-xl",
};

export interface AnimatedButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  glow?: boolean;
  children?: ReactNode;
}

/**
 * Premium animated button with asymmetric motion timing (motion.dev):
 * - Press down: fast 0.1s (feels responsive)
 * - Release: slow spring settle ~0.5s (feels premium)
 * - Hover: gentle lift + scale
 * Respects prefers-reduced-motion. Visible focus ring for keyboard users.
 */
export const AnimatedButton = forwardRef<
  HTMLButtonElement,
  AnimatedButtonProps
>(function AnimatedButton(
  {
    variant = "primary",
    size = "md",
    icon,
    glow = false,
    className,
    children,
    disabled,
    ...rest
  },
  ref,
) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.button
      ref={ref}
      className={cn(
        "relative inline-flex cursor-pointer items-center justify-center font-semibold",
        "transition-colors duration-200 select-none",
        "disabled:opacity-40 disabled:pointer-events-none",
        "focus-visible:outline-2 focus-visible:outline-indigo-400 focus-visible:outline-offset-2",
        variantStyles[variant],
        sizeStyles[size],
        glow && "shadow-[0_0_24px_rgba(99,102,241,0.45)]",
        className,
      )}
      whileHover={
        reduceMotion || disabled
          ? undefined
          : {
              scale: 1.03,
              y: -1,
              transition: { type: "spring", stiffness: 260, damping: 26 },
            }
      }
      whileTap={
        reduceMotion || disabled
          ? undefined
          : { scale: 0.96, y: 0, transition: { duration: 0.1 } }
      }
      disabled={disabled}
      {...(rest as object)}
    >
      {icon && (
        <motion.span
          className="inline-flex shrink-0"
          whileHover={reduceMotion ? undefined : { rotate: 8, scale: 1.1 }}
          transition={{ type: "spring", stiffness: 500, damping: 15 }}
        >
          {icon}
        </motion.span>
      )}
      {children}
    </motion.button>
  );
});

/**
 * Shimmer button — animated light sweep across the face, for primary AI CTAs.
 * (21st.dev Shimmer Button pattern, adapted.)
 */
export function ShimmerButton({
  icon,
  children,
  className,
  disabled,
  ...rest
}: AnimatedButtonProps) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.button
      className={cn(
        "relative inline-flex cursor-pointer items-center justify-center gap-2 overflow-hidden",
        "rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white",
        "shadow-[0_0_24px_rgba(99,102,241,0.45)]",
        "disabled:opacity-40 disabled:pointer-events-none",
        "focus-visible:outline-2 focus-visible:outline-indigo-300 focus-visible:outline-offset-2",
        className,
      )}
      whileHover={
        reduceMotion || disabled
          ? undefined
          : {
              scale: 1.03,
              y: -1,
              transition: { type: "spring", stiffness: 260, damping: 26 },
            }
      }
      whileTap={
        reduceMotion || disabled
          ? undefined
          : { scale: 0.96, y: 0, transition: { duration: 0.1 } }
      }
      disabled={disabled}
      {...(rest as object)}
    >
      <span className="relative z-10 inline-flex items-center gap-2">
        {icon}
        {children}
      </span>
      {!reduceMotion && !disabled && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent"
          initial={{ x: "-160%" }}
          animate={{ x: "320%" }}
          transition={{ repeat: Infinity, duration: 2.4, ease: "linear" }}
        />
      )}
    </motion.button>
  );
}

/**
 * Icon-only action button with springy scale feedback.
 */
export function AnimatedIconButton({
  children,
  label,
  className,
  ...rest
}: AnimatedButtonProps & { label: string }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.button
      aria-label={label}
      title={label}
      className={cn(
        "grid cursor-pointer place-items-center rounded-xl p-2 text-zinc-400",
        "hover:text-white hover:bg-white/10",
        "disabled:opacity-40 disabled:pointer-events-none",
        "focus-visible:outline-2 focus-visible:outline-indigo-400 focus-visible:outline-offset-2",
        className,
      )}
      whileHover={
        reduceMotion
          ? undefined
          : {
              scale: 1.12,
              rotate: 4,
              transition: { type: "spring", stiffness: 500, damping: 18 },
            }
      }
      whileTap={reduceMotion ? undefined : { scale: 0.88, transition: { duration: 0.1 } }}
      {...(rest as object)}
    >
      {children}
    </motion.button>
  );
}
