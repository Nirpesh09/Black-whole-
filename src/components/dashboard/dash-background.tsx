import { SmokeyBackground } from "@/components/ui/smokey-background";

/** Ambient animated backdrop: dot grid, drifting gradient orbs, soft vignette. */
export function DashBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden bg-background" aria-hidden="true">
      <SmokeyBackground color="#2563eb" className="opacity-20" />
      <div className="absolute inset-0 bg-background/80" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/25 to-transparent" />
    </div>
  );
}
