# Normal agent: one live activity box, Lovable-style

Scope: the normal agent only (project workspace). The Superagent stays as it is.

## What you'll see

1. **Send a prompt → only a breathing glow.** No box, no text, no spinner, no plan card, no search chips — just a smooth 4K glow next to the agent mark, until the first *real* event arrives from the server.
2. **Then one small Activity box appears.** A single compact card, not a pile of boxes. It shows the current real action, one line at a time, with a live elapsed timer and a running count ("7 steps · 12s"). Every row is a real backend event: analysing, planning, searching, opening a website, reading a file, writing a file, checking a link, reviewing the build.
3. **Click the box → it expands into the preview pane.** The right-hand preview area switches to a full "Activity" view showing the complete timeline: every step, its real inputs (the query, the URL, the file path), its real output (result count, bytes written, screenshot, error text), and per-step duration. A back/close control returns the pane to Preview. If you never click, everything stays inside the small box.
4. **When the run ends → the box collapses into a summary + checkpoint.** One line summary ("Built 6 files · 2 searches · 41s"), expandable, plus a Checkpoint entry with a timestamp and the file set from that run, so you can see and restore what the project looked like at that point.

## Honesty rules (no fake anything)

- Rows are rendered **only** from real streamed events. No simulated delays, no invented "installing dependencies" rows, no pre-scripted step lists.
- A step turns green only when the tool actually returned; failures render red with the real error message and a Retry action.
- Command execution and npm installs are **not** faked. The generated sites are real static multi-file projects (HTML/CSS/JS), so instead of pretending to run a terminal, the agent shows the real equivalents it actually performs: dependency/asset resolution (each external font/script/image URL is really fetched and verified), a real link/asset check across generated pages, and the real self-review pass. If you later want a true terminal + npm, that needs a sandboxed runner — a separate build I'd scope on its own rather than mock now.

## Steps the box can show (all real)

Analysing the brief · Writing the plan · Searching the web (real query + result count) · Opening a website (real URL + screenshot) · Checking a site/link (real status code) · Listing project files · Reading a file (real path + bytes) · Writing a file (real path + bytes) · Verifying assets and links · Reviewing the build (real issues found and fixed) · Saving checkpoint.

## Technical notes

- `src/routes/api/build-chat.ts`: emit granular custom stream parts (`data-step` with `id`, `label`, `detail`, `status`, `startedAt`, `endedAt`, `error`) around every tool call, plus new real verification steps (asset/link check) and a `data-checkpoint` part at the end carrying the file set and summary counts. Tool inputs/outputs stay the single source of truth.
- New `src/components/agent/ActivityBox.tsx`: the collapsed live card (current line, timer, step count, click-to-expand) and the end-of-run summary/checkpoint state. Replaces the multi-box rendering currently coming from `ThinkingSequence` inside `BuildChat`.
- New `src/components/agent/ActivityPanel.tsx`: the expanded timeline rendered in the right pane.
- `src/components/workspace/BuildChat.tsx`: strip the extra per-message surfaces (`SearchResults` chips, `CreatedFiles` list, standalone thinking boxes) so step 1 is a bare glow and everything else lives in the one Activity box; lift an `activity` state up via a callback.
- `src/routes/_authenticated/workspace.$projectId.tsx`: add an `activity` view alongside `preview` / `code`, switched on when the box is clicked and restorable to Preview.
- `ThinkingSequence.tsx` is reduced to the pure breathing glow (step 1) and its box logic moves into `ActivityBox`; the Superagent keeps its current behaviour by continuing to use the existing component path.
- Checkpoints persist as a `checkpoint` record in the existing project messages storage (same durable path the file set already uses), so they survive reload.
