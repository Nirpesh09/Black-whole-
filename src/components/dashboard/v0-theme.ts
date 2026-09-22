import type { Transition, Variants } from "framer-motion";

/**
 * Sleek neutral-dark palette for the v0-style command center dashboard.
 * Self-contained so the dashboard can render dark even though the rest of
 * the app is a light theme.
 */
export const V = {
  bg: "var(--d-bg)",
  bgSoft: "var(--d-bg-soft)",
  surface: "var(--d-surface)",
  panel: "var(--d-panel)",
  panelHover: "var(--d-panel-hover)",
  panelStrong: "var(--d-panel-strong)",
  border: "var(--d-border)",
  borderStrong: "var(--d-border-strong)",
  text: "var(--d-text)",
  muted: "var(--d-muted)",
  faint: "var(--d-faint)",
  indigo: "#6366f1",
  violet: "#8b5cf6",
  cyan: "#22d3ee",
  emerald: "#34d399",
  amber: "#fbbf24",
  rose: "#fb7185",
} as const;

export const spring: Transition = { type: "spring", stiffness: 260, damping: 26, mass: 0.9 };

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 18, filter: "blur(6px)" },
  show: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
  },
};

export const stagger = (delay = 0.06): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: delay, delayChildren: 0.04 } },
});

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 5) return "Burning the midnight oil";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 22) return "Good evening";
  return "Working late";
}

export function timeAgo(iso: string | null, now = Date.now()) {
  if (!iso) return "just now";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "recently";
  const diff = Math.max(0, now - t);
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
