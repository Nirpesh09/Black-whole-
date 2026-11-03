import { useEffect } from "react";

/**
 * ClickFX — 21st.dev-style ripple on EVERY clickable surface, site-wide.
 *
 * One global pointerdown listener spawns a soft expanding ripple inside the
 * closest button / link / [role=button] — no per-component wiring needed, so
 * every button on every page (login, dashboard, chat, master) animates on
 * click. Zero-cost when nothing is clicked; ripples self-remove on
 * animationend. Disabled under prefers-reduced-motion via CSS.
 */
export function ClickFX() {
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      // OPT-IN only. This used to attach to every button and link on the site,
      // injecting a span plus `position/overflow` styles on each click — which
      // visibly stretched and shifted controls. A control now ripples only
      // when it explicitly asks for it with data-ripple.
      const el = target?.closest?.("[data-ripple]") as HTMLElement | null;
      if (!el || el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true") return;

      const rect = el.getBoundingClientRect();
      // Cap the ripple inside the control so it can never paint outside it.
      const size = Math.min(Math.max(rect.width, rect.height) * 2.1, 340);
      const ripple = document.createElement("span");
      ripple.className = "bw-click-ripple";
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
      if (getComputedStyle(el).position === "static") {
        el.style.position = "relative";
      }
      if (el.tagName !== "BUTTON") el.style.overflow = "hidden";
      el.appendChild(ripple);
      ripple.addEventListener("animationend", () => ripple.remove());
    };

    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  return null;
}
