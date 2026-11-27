import { memo, useEffect, useRef, type AnimationEvent, type CSSProperties } from "react";
import type { SignalShape } from "./studio-motion";
import "./studio-signal.css";

// A small phosphor display. Every drawing uses the same physical cells, so a
// second tool can interrupt a transition at its current brightness.
const plates = {
  eclipse: [
    "               ",
    "      +##+     ",
    "     ##++##    ",
    "    ##    ##   ",
    "   +#      #+  ",
    "   #+      +# +",
    " ++#    ++#####",
    "############++ ",
    " +#####++  #   ",
    "    +#    #+   ",
    "     +####+    ",
    "       ++      ",
  ],
  page: [
    "   #######     ",
    "   #     ##    ",
    "   #     #+#   ",
    "   #     ####  ",
    "   #        #  ",
    "   #  ++++  #  ",
    "   #        #  ",
    "   #  ###   #  ",
    "   #        #  ",
    "   #  ++    #  ",
    "   #        #  ",
    "   ##########  ",
  ],
  edit: [
    "          +#+  ",
    "         ## ## ",
    "        ##   ##",
    "       ###+ ## ",
    "      ## +###  ",
    "     ##   ##   ",
    "    ##   ##    ",
    "   ##   ##     ",
    "   #+  ##      ",
    "  +#++##       ",
    "  ####+        ",
    "  ++           ",
  ],
  terminal: [
    "               ",
    "               ",
    " ##            ",
    "  ##           ",
    "   ##          ",
    "    ##         ",
    "    ##         ",
    "   ##          ",
    "  ##           ",
    " ##    ####### ",
    "       +++++++ ",
    "               ",
  ],
  inspect: [
    "    +####+     ",
    "   ##    ##    ",
    "  ##      ##   ",
    "  #        #   ",
    "  #        #   ",
    "  #        #   ",
    "  ##      ##   ",
    "   ##    ##    ",
    "    +#####++   ",
    "          ##+  ",
    "           ##+ ",
    "            ## ",
  ],
  window: [
    "               ",
    " +###########+ ",
    " #           # ",
    " # + +       # ",
    " ############# ",
    " #           # ",
    " #           # ",
    " #           # ",
    " #           # ",
    " #           # ",
    " +###########+ ",
    "               ",
  ],
  branch: [
    "  +#+          ",
    "  # #          ",
    "  +#+     +#+  ",
    "   #      # #  ",
    "   #      +#+  ",
    "   #       #   ",
    "   #      #+   ",
    "   #######+    ",
    "   #           ",
    "  +#+          ",
    "  # #          ",
    "  +#+          ",
  ],
  pause: [
    "               ",
    "               ",
    "    ##   ##    ",
    "    ##   ##    ",
    "    ##   ##    ",
    "    ##   ##    ",
    "    ##   ##    ",
    "    ##   ##    ",
    "    ##   ##    ",
    "    ##   ##    ",
    "               ",
    "               ",
  ],
  pending: [
    "               ",
    "               ",
    "               ",
    "               ",
    "               ",
    "  ##   ##   ## ",
    "  ##   ##   ## ",
  ],
  check: [
    "               ",
    "               ",
    "            +#+",
    "           ### ",
    "          ###  ",
    "         ###   ",
    "  ++    ###    ",
    "  ###  ###     ",
    "   ######      ",
    "    ####       ",
    "     ++        ",
    "               ",
  ],
  cross: [
    "               ",
    "               ",
    "   ##     ##   ",
    "    ##   ##    ",
    "     ## ##     ",
    "      ###      ",
    "      ###      ",
    "     ## ##     ",
    "    ##   ##    ",
    "   ##     ##   ",
    "               ",
    "               ",
  ],
  dash: [
    "               ",
    "               ",
    "               ",
    "               ",
    "               ",
    "   #########   ",
    "   +++++++++   ",
  ],
} satisfies Record<SignalShape, string[]>;

// A column is one painted element. Keeping even the unlit cells in each
// shadow list lets CSS interpolate their intensity on a real state change.
const columns = new Map<SignalShape, CSSProperties[]>();
for (const [name, rows] of Object.entries(plates)) {
  const ink = Array.from({ length: 15 }, (_, x) => {
    const lamps = Array.from({ length: 12 }, (_, y) => {
      const value = rows[y]?.[x];
      const color =
        value === "#" ? "currentColor" : value === "+" ? "var(--signal-mid)" : "transparent";
      return `0 ${((y - 5.5) / 16).toFixed(4)}em ${color}`;
    });
    return {
      left: `${50 + (x - 7) * 6.25}%`,
      boxShadow: lamps.join(","),
      "--signal-delay": `${x * 10}ms`,
    };
  });
  columns.set(name as SignalShape, ink);
}

function alignBreath(event: AnimationEvent<HTMLSpanElement>) {
  if (event.animationName !== "studio-inhale" || document.hidden) return;
  const ink = event.target as HTMLElement;
  if (typeof CSSAnimation === "undefined" || !ink.getAnimations) return;
  const breath = ink
    .getAnimations()
    .find(
      (animation) =>
        animation instanceof CSSAnimation && animation.animationName === event.animationName,
    );
  const duration = breath?.effect?.getTiming().duration;
  if (breath && typeof duration === "number" && duration > 0) {
    // All locations start at the same phase, including after a reload. CSS
    // supplies every subsequent frame. No clock or render loop runs in React.
    breath.startTime = -(performance.timeOrigin % duration);
  }
}

export const StudioSignal = memo(function StudioSignal({
  shape = "eclipse",
  active = false,
}: {
  shape?: SignalShape;
  active?: boolean;
}) {
  return (
    <span
      className="studio-signal"
      data-shape={shape}
      data-active={active}
      aria-hidden="true"
      onAnimationStart={active ? alignBreath : undefined}
    >
      <span className="studio-signal-ink">
        {columns.get(shape)!.map((style, x) => (
          <i key={x} style={style} />
        ))}
      </span>
    </span>
  );
});

export function SignalCaption({ text, cue }: { text: string; cue?: string }) {
  const lastCue = useRef(cue);
  const caption = useRef<HTMLElement>(null);
  useEffect(() => {
    const changed = cue !== lastCue.current;
    lastCue.current = cue;
    const element = caption.current;
    // A restored snapshot is already on screen. Only a new, visible action earns light.
    if (
      !changed ||
      !cue ||
      !element?.closest("[data-signal-visible]") ||
      document.hidden ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const clear = () => element.removeAttribute("data-arrival");
    element.setAttribute("data-arrival", "");
    element.addEventListener("animationend", clear);
    element.addEventListener("animationcancel", clear);
    return () => {
      element.removeEventListener("animationend", clear);
      element.removeEventListener("animationcancel", clear);
    };
  }, [cue]);
  return (
    <strong key={cue ?? text} ref={caption} className="studio-signal-caption">
      {text}
    </strong>
  );
}
