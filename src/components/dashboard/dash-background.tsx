import { SmokeyBackground } from "@/components/ui/smokey-background";

/** Ambient animated backdrop: dot grid, drifting gradient orbs, soft vignette. */
export function DashBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden bg-background" aria-hidden="true">
      <SmokeyBackground color="#f25b2a" className="opacity-45" />
      <div className="absolute inset-0 bg-background/45" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-foreground/30 to-transparent" />
    </div>
  );
}
