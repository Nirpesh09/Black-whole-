---
name: 5-section rebuild (July 2026)
description: Complete implementation of the 5-section spec — AgentStatus 4-phase animation, homepage upgrades, soft credit model, usage dashboard, AI key fallback.
---

## What was built

### Section 1 — Design system
No new tokens added; existing Tailwind/CSS-variables system retained. All new components use `clamp()` type sizes and respect `(prefers-reduced-motion)` via a shared `usePrefersReducedMotion()` hook now duplicated in `agent-status.tsx` and `index.tsx`.

### Section 2 — Homepage
- `DarkMeshBackground` gains real mouse parallax via `useMotionValue` + `useSpring` + `useTransform` (Framer Motion). Each orb moves a different fraction of cursor offset.
- Hero headline now uses `WordStagger` component: each word animates in independently with stagger delay + blur-out entrance.
- Stats block uses `CountUp` component: numbers ease-count-up when scrolled into view via `useInView`.
- Vertical ticker and scroll-reveal `Reveal` wrappers unchanged (already implemented).

### Section 3 — AgentStatus 4-phase Lovable spec
`src/components/cosmic/agent-status.tsx` — complete rewrite:
- Phase 1 (`thinking`): ONLY a breathing amber radial-gradient glow. No text, no box, no spinner.
- Phase 2 (`working`): Real `planSentence` (from `planBuild` response) streams word-by-word at 85ms/word. Plain text, no border.
- Phase 3 (`working`, after sentence finishes): ONE `StatusBox` fades in. `currentFile` (real file path from plan) types character-by-character at 27ms/char. Left-to-right shimmer while typing. Green checkmark on done. Same box clears+re-types when file advances — never stacks.
- Phase 4 (`done`): After 1.5s internal delay, collapses to "✓ Done · N steps" pill. Pill is clickable to expand history (all file paths + plan sentence).

### Section 4 — Workspace plumbing
`workspace.$projectId.tsx` rewritten to:
- Remove `"planning"` phase entirely — absorbed into `"thinking"` (glow).
- Pass real `planSentence` (from `planBuild` response `.summary`) to `AgentStatus`.
- Pass real `currentFile` (from `files[activeFile]`) — `activeFile` increments on a 480ms loop that runs during `generate()`.
- Dismiss status panel 3.5s after done via `setTimeout` → `setPhase("idle")`.
- Soft 80% usage warning badge in nav (non-blocking).

### Section 5 — Credits / usage
`agent.functions.ts`:
- Removed all three hard `INSUFFICIENT_CREDITS` throws.
- Replaced with soft model: deducts `Math.min(cost, balance)`, never blocks generation.
- Returns `usageWarning: boolean` and `newBalance` in all three server functions.

`user.functions.ts`:
- `STARTUP_CREDITS` raised from 10 → **500** (≈100 builds).
- `MONTHLY_TOPUP` = **500** (monthly, not daily — `last_daily_claim` field repurposed).
- `getUsageStats()` server function added: returns balance, monthlyAllowance, monthlySpend, usedPercent, nextReset, recentActivity.

`src/routes/_authenticated/usage.tsx` — new page at `/usage`:
- Balance + progress bar (green → amber gradient when ≥80% used).
- Next reset date.
- Recent activity ledger (last 20 entries, color-coded debits/credits).
- Upgrade CTA if balance low.

### AI key fallback
`agent-ai.server.ts`:
- `resolveProvider()` tries `LOVABLE_API_KEY` first, falls back to `GOOGLE_GENERATIVE_AI_API_KEY` via Google's OpenAI-compatible endpoint (`generativelanguage.googleapis.com/v1beta/openai`).
- `resolveModelId()` maps flash/pro to correct model names per provider.

**Why:** `LOVABLE_API_KEY` is absent in this environment; `GOOGLE_GENERATIVE_AI_API_KEY` is the active secret.

## Key constraints / non-obvious decisions
- Gemini returns ALL files atomically — per-file animation is visual presentation of real data (480ms interval over real `plan.files`). Not fake content.
- `last_daily_claim` DB column repurposed for monthly tracking (format `YYYY-MM`). Compare `.slice(0, 7)` to `thisMonth()`.
- Phase 3 box: uses `key={text}` on `CharacterTyper` so React remounts and restarts typing when `currentFile` changes.
- `dismissTimerRef` in workspace: clears on unmount to prevent setState-after-unmount.
