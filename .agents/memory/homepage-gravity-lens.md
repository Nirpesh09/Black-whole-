# Homepage v3 — GravityLens (2026-10-01)

- `src/components/home/GravityLens.tsx` renders the hero black hole from real
  Schwarzschild null geodesics (Binet equation u'' + u = 1.5 u², symplectic
  Euler per pixel, analytic disk-plane crossings at φ₁ = atan2(−e1.y, e2.y) and
  φ₁ + π, Doppler δ³ · gravitational redshift g³ shading). Validated with
  glslangValidator and a CPU port of the same maths (`sim.cjs`, not committed).
- Quality governor: internal render scale steps down on >21 ms frames and back up
  after ~4 s under 11 ms, so 4K displays earn full resolution. Loop pauses when
  offscreen / tab hidden; still frame under reduced motion; CSS fallback without
  WebGL2. Never call `loseContext()` on cleanup — the canvas is reused.
- `uDay` is a smoothed float, so the UTC day/night flip cross-fades the palette.
- Homepage composer (`HeroComposer.tsx`) writes Build/Plan + reasoning to the same
  localStorage keys the studio reads (`warp:build-mode`, `warp:reasoning`); the
  brief-strength meter is deterministic local heuristics, not a model call.
