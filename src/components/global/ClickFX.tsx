import { useEffect } from "react";
import { useQuietEffects } from "./useQuietEffects";

const controls =
  'button,[role="button"],[role="tab"],input[type="button"],input[type="submit"],input[type="reset"],summary,a[data-ripple],a.bwh-cta,a.bwh-watch,a.bwh-getstarted,.bwh-pill a,.bwx a.btn';

/** One delegated effect for pointer, keyboard and assistive activation.
 * No injected children or changes to layout, overflow or positioning. */
export function ClickFX() {
  const quiet = useQuietEffects();
  useEffect(() => {
    document.documentElement.toggleAttribute("data-bw-quiet", quiet);
    if (quiet) return;
    const active = new Map<HTMLElement, Animation>();
    function flash(e: Event) {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>(controls) : null;
      if (!el || el.matches(':disabled,[aria-disabled="true"],[data-disabled]') || !el.animate)
        return;
      active.get(el)?.cancel();
      const shadow = getComputedStyle(el).boxShadow;
      const base = shadow === "none" ? "" : shadow + ", ";
      const pulse = el.animate(
        [
          { boxShadow: base + "inset 0 0 0 1px #9083ff95,0 0 0 0 #968aff60" },
          { boxShadow: base + "inset 0 0 0 1px #9083ff00,0 0 0 7px #968aff00" },
        ],
        { duration: 420, easing: "cubic-bezier(.18,.7,.2,1)" },
      );
      active.set(el, pulse);
      pulse.onfinish = pulse.oncancel = () => {
        if (active.get(el) === pulse) active.delete(el);
      };
    }
    const down = (e: PointerEvent) => {
      if (e.isPrimary && e.button === 0) flash(e);
    };
    const click = (e: MouseEvent) => {
      if (e.detail === 0) flash(e);
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("click", click, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("click", click, true);
      active.forEach((pulse) => pulse.cancel());
      active.clear();
    };
  }, [quiet]);
  return null;
}
