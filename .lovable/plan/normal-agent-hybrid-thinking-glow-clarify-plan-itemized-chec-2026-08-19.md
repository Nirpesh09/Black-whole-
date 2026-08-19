# Normal Agent — hybrid thinking: glow → clarify → plan → itemized checklist → split layout

Rebuild the Normal Agent's working experience in four visible phases, all driven by real streamed backend events, and make the workspace go full-screen while working and split only when a real build finishes.

## What changes

### Phase 1 — breathing glow only
In `BuildChat.tsx`, while the run has started but no step/tool event and no text has arrived, show only the glow (no "Thinking" label, no box). Retune `BreathingGlow` to the spec: 25% → 60% → 25% opacity, 1.2s ease-in-out loop, 32–40px blur, warm amber/gold. Fades out over 200ms when the first real event arrives.

### Phase 2 — real clarifying question (only when genuinely ambiguous)
Add an `ask_clarification` tool to `/api/build-chat` that the model may call **only** when the brief is truly under-specified. It returns the model-generated question plus 2–4 model-generated options (never hardcoded). The system prompt currently forbids all questions in Build mode; that becomes "ask at most one clarification, and only when a required detail is missing".

A new `ClarificationCard` renders in the chat: short reason sentence, radio options, "Other" free-text field, Submit button. The run ends after the question; submitting sends the answer as the next message so the agent proceeds with the real answer in context. Clear requests skip this entirely.

### Phase 3 — streamed plan summary as plain text
`propose_plan` stops rendering as a card in the normal build flow. Instead the model streams 2–4 real sentences describing what it's building and how (based on the real brief plus any Phase 2 answer). Plan mode keeps its existing approval bar behaviour.

### Phase 4 — itemized execution checklist
Replace `ActivityStream` with a `ExecutionChecklist` component: a vertical list that grows as real `data-step` / tool events arrive.
- Running: small spinner, gerund label, animated ellipsis.
- Done: green check, past-tense label ("Files read", "Site written", "Assets verified", "Checkpoint saved").
- Failed: red X with the real error text, never hidden.
- Items persist top-to-bottom for the whole run.

The server already emits real steps for reading files, generating, per-file writes, verification, review and checkpoint. This work extends the emitter to also cover, with real labels only when the operation actually runs: searching (real query), analysing a reference site/file, verifying the build, and any real database write. Nothing is emitted speculatively.

Honest limitation to flag: this app's server runtime has no shell, so a real "Running command: …" item cannot exist for the Normal Agent — it would be fake. The checklist will therefore never show that row unless a real command-execution backend is added later. Same for "Installing dependencies". I'd rather leave those out than fake them.

### Phase 5 — expandable sub-items
Checklist items covering multiple real files (reading, writing) collapse into one parent row with a chevron. Expanding shows one row per real file path with its own status icon, taken from the real per-file step events already emitted. Auto-collapses when the parent completes, re-expandable.

### Phase 6 — full-screen during work, split when done
In `workspace.$projectId.tsx`, the split is currently driven only by "html exists". It becomes: chat is full width while a run is busy **or** no real build has completed for this project; the preview panel animates in (300–400ms width/opacity transition) only once the run finishes and a real `build_website` result with generated files exists. Once split for a project, it stays split for the session; a brand-new project starts full-screen again. A failed run does not split.

## Technical notes
- Files: `src/routes/api/build-chat.ts` (new `ask_clarification` tool, extra real step emissions, prompt rules), `src/components/agent/activity.ts` (parent/child step grouping), new `src/components/agent/ExecutionChecklist.tsx` and `src/components/agent/ClarificationCard.tsx`, `src/components/agent/ActivityBox.tsx` (glow timing/colour), `src/components/workspace/BuildChat.tsx`, `src/routes/_authenticated/workspace.$projectId.tsx`.
- `ActivityStream.tsx` / `ActivityChecklist.tsx` are superseded and removed from the Normal Agent path.
- No database migration needed; file writes already go to durable project storage.

## Verification I will run
Send "hey" (glow → plain reply → no checklist → no split), an ambiguous "build me a page" (real clarify card, waits for the answer), then a real multi-step build (full screen throughout, plan sentences, checklist rows with real labels, expandable file list with real paths, then a smooth split into chat + live iframe preview). Also a fresh project (returns to full screen) and a forced failure (red X with the real error, no split). I'll report exactly what each step actually produced.
