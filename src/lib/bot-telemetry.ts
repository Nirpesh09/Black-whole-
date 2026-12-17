// Client interaction telemetry for the invisible bot gate.
//
// Counts only — no key values, no pointer coordinates, no content. The
// backend treats this as one spoofable signal among several; its job is
// catching cheap bots (instant scripted click, zero interaction), not
// proving humanity on its own.

import type { BotTelemetry } from "./bot-gate-shared";

export interface BotTelemetryCollector {
  /** Snapshot the counters, optionally marking the honeypot state. */
  snapshot: (honeypotFilled?: boolean) => BotTelemetry;
  dispose: () => void;
}

export function startBotTelemetry(): BotTelemetryCollector {
  const startedAt = performance.now();
  const counts = { pointerMoves: 0, pointerDowns: 0, keyDowns: 0, touches: 0, scrolls: 0 };
  const onPointerMove = () => { counts.pointerMoves += 1; };
  const onPointerDown = () => { counts.pointerDowns += 1; };
  const onKeyDown = () => { counts.keyDowns += 1; };
  const onTouch = () => { counts.touches += 1; };
  const onScroll = () => { counts.scrolls += 1; };

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerdown", onPointerDown, { passive: true });
  window.addEventListener("keydown", onKeyDown, { passive: true });
  window.addEventListener("touchstart", onTouch, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });

  return {
    snapshot: (honeypotFilled = false) => ({
      msSinceLoad: Math.round(performance.now() - startedAt),
      ...counts,
      webdriver: navigator.webdriver === true,
      languageCount: navigator.languages?.length ?? 0,
      honeypotFilled,
    }),
    dispose: () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("scroll", onScroll);
    },
  };
}
