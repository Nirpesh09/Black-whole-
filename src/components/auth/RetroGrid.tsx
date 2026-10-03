/**
 * RetroGrid — the animated perspective grid used by emergent.sh's login
 * screen, ported faithfully. A wireframe "floor" tilts away from the viewer
 * (rotateX) inside a perspective container and scrolls toward them forever,
 * while a radial fade dissolves its edges into the page background.
 *
 * All values are Emergent's own defaults unless overridden by the caller:
 * 20×15px cells, 1px lines at 0.4 opacity, 45° tilt, 15s loop, 450px
 * perspective, 70% fade.
 */

type RetroGridProps = {
  /** Fraction of the host the grid band covers, e.g. "50%". */
  height?: string;
  /** Virtual height of the moving grid plane, e.g. "500%". */
  gridHeight?: string;
  /** Where the band starts, e.g. "50%" (top offset). */
  top?: string;
  /** Horizontal cell size in px. */
  gridSizeX?: number;
  /** Vertical cell size in px. */
  gridSizeY?: number;
  /** Line thickness in px. */
  gridLineWidth?: number;
  /** Line opacity 0–1. */
  gridOpacity?: number;
  /** Radial fade intensity 0–100. */
  fadeIntensity?: number;
  /** Backdrop color the fade dissolves into. */
  backgroundColor?: string;
  /** "r, g, b" triple for the fade overlay. */
  fadeRgb?: string;
  /** "r, g, b" triple for the grid lines. */
  lineRgb?: string;
  showFade?: boolean;
  animate?: boolean;
  /** Seconds per scroll cycle. */
  animationDuration?: number;
  /** Tilt of the grid plane in degrees. */
  rotationX?: number;
  /** Parent perspective in px. */
  perspectiveValue?: number;
  className?: string;
};

export function RetroGrid({
  height = "100%",
  gridHeight = "500%",
  top = "0",
  gridSizeX = 20,
  gridSizeY = 15,
  gridLineWidth = 1,
  gridOpacity = 0.4,
  fadeIntensity = 70,
  backgroundColor,
  fadeRgb = "4, 6, 10",
  lineRgb = "128, 128, 128",
  showFade = true,
  animate = true,
  animationDuration = 15,
  rotationX = 45,
  perspectiveValue = 450,
  className = "",
}: RetroGridProps) {
  const background = backgroundColor ?? "var(--retro-grid-bg, #04060a)";

  const container: React.CSSProperties = {
    position: "absolute",
    inset: 0,
    top,
    width: "100%",
    height,
    opacity: 0.8,
    backgroundColor: background,
  };

  const gridContainer: React.CSSProperties = {
    position: "relative",
    width: "100%",
    height: "100%",
    overflow: "hidden",
    perspective: `${perspectiveValue}px`,
  };

  const gridFade: React.CSSProperties = {
    position: "absolute",
    zIndex: 10,
    width: "100%",
    height: "100%",
    background: showFade
      ? `radial-gradient(ellipse at 50% 50%, rgba(${fadeRgb}, 0) 0%, rgba(${fadeRgb}, 1) ${fadeIntensity}%)`
      : "transparent",
  };

  const gridLines: React.CSSProperties = {
    width: "100%",
    height: gridHeight,
    backgroundImage: `
      linear-gradient(to right, rgba(${lineRgb}, ${gridOpacity}) ${gridLineWidth}px, transparent ${gridLineWidth / 2}px),
      linear-gradient(to bottom, rgba(${lineRgb}, ${gridOpacity}) ${gridLineWidth}px, transparent ${gridLineWidth / 2}px)
    `,
    backgroundSize: `${gridSizeX}px ${gridSizeY}px`,
    transformOrigin: "100% 0 0",
    ...(animate
      ? { animation: `retro-grid-animation-${rotationX} ${animationDuration}s linear infinite` }
      : { transform: `rotateX(${rotationX}deg) translateY(-25%)` }),
  };

  const keyframes = animate
    ? `
      @keyframes retro-grid-animation-${rotationX} {
        0% {
          transform: rotateX(${rotationX}deg) translateY(-50%);
        }
        100% {
          transform: rotateX(${rotationX}deg) translateY(0);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .retro-grid-plane-${rotationX} {
          animation: none !important;
          transform: rotateX(${rotationX}deg) translateY(-25%);
        }
      }
    `
    : "";

  return (
    <div style={container} className={`pointer-events-none ${className}`} aria-hidden="true">
      {animate && <style>{keyframes}</style>}
      <div style={gridContainer}>
        <div style={gridFade} />
        <div
          style={gridLines}
          className={animate ? `retro-grid-plane-${rotationX}` : undefined}
        />
      </div>
    </div>
  );
}
