import { useEffect, useRef } from "react";

const words = ["Ideating", "Forming", "Crafting", "Elucidating"];
const hold = 2800;
const rewrite = 750;

// The ambient display owns its clock. A tool update never restarts the session.
export function WorkingIndicator({
  startedAt,
  toolCount,
}: {
  startedAt?: number;
  toolCount: number;
}) {
  const clock = useRef<HTMLTimeElement>(null);
  useEffect(() => {
    if (!startedAt || !clock.current) return;
    const initial = Math.max(0, Date.now() - startedAt);
    const origin = performance.now();
    const tick = () => {
      const seconds = Math.floor((initial + performance.now() - origin) / 1000);
      if (clock.current && !document.hidden)
        clock.current.textContent =
          Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [startedAt]);
  const label = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = label.current;
    if (!node) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let elapsed = 0;
    let started = performance.now();
    let timer = 0;
    let running = false;
    function draw() {
      if (!node || !running) return;
      const time = elapsed + performance.now() - started;
      const cycle = hold + rewrite;
      const index = Math.floor(time / cycle) % words.length;
      const from = words[index];
      const to = words[(index + 1) % words.length];
      const phase = time % cycle;
      const cells = Math.max(from.length, to.length);
      const cursor = Math.floor(((phase - hold) / rewrite) * cells);
      node.textContent =
        phase < hold
          ? from + "…"
          : to.slice(0, cursor).padEnd(cursor) + "▌" + from.slice(cursor + 1);
      timer = window.setTimeout(draw, phase < hold ? hold - phase : rewrite / cells);
    }
    function sync() {
      clearTimeout(timer);
      if (running) elapsed += performance.now() - started;
      running = !document.hidden && !reduced.matches;
      started = performance.now();
      if (running) draw();
      else if (node && reduced.matches) node.textContent = "Working…";
    }
    sync();
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(timer);
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return (
    <div className="bw-ambient" aria-hidden="true">
      <svg viewBox="-12 -12 24 24" width="22" height="22" fill="currentColor">
        <circle r="2.5" />
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i} transform={`rotate(${45 * i})`}>
            <path
              className={i % 2 ? "bw-ray short" : "bw-ray"}
              d="M-1.8 -2 Q-2 -5 0 -10 Q2 -5 1.8 -2Z"
            />
          </g>
        ))}
      </svg>
      <span ref={label}>Working…</span>
      <small>
        {startedAt ? <time ref={clock} /> : null} · {toolCount} recorded tool{" "}
        {toolCount === 1 ? "call" : "calls"}
      </small>
    </div>
  );
}
