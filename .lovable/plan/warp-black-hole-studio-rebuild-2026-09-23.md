# Warp Black-Hole Studio Rebuild

## Goal

Rebuild Warp around the selected Cybernetic Glass HUD structure, but use Lovable’s clear build workflow instead of a terminal-heavy mockup. The visual system is locked to Black & Cyan (`#050607`, `#15191D`, `#38D9F5`, `#F5F7FA`) with Syne headings and Plus Jakarta Sans body text.

The experience will feel cinematic and highly animated while remaining readable: the black hole supplies depth, opaque surfaces carry information, glass is reserved for the prompt composer, and breathing RGB effects appear only while real agent work is active.

## 1. Replace the dashboard completely

- Delete the current dashboard presentation modules (`StudioPrompt` and `RecentProjects`) and replace the current dashboard route markup rather than layering another version on top.
- Add the supplied `black-hole.tsx` wrapper under the UI components folder.
- Build the missing `black-hole-utils/renderer` implementation with Three.js: WebGL accretion disk, gravitational lensing, star field, pointer response, resize handling, reduced-motion fallback, and guaranteed disposal.
- Make the canvas a full-bleed background behind the first viewport; keep all navigation and content readable in opaque or controlled glass surfaces.
- Rebuild the dashboard as a Lovable-style project studio:
  - compact Warp header, project search, Superagent, profile
  - one central glass prompt composer with animated prompt examples
  - Build/Plan, reasoning, and model controls inside the composer
  - real recent-project thumbnails and timestamps below
  - in-app collaboration invitations without requiring email delivery
- Preserve project creation, search, invitation acceptance, profile controls, and navigation.

## 2. Rebuild the normal agent experience

- Replace the current chat/workspace presentation with a cleaner three-surface system:
  - conversation and composer
  - live preview/code
  - real activity and file changes
- Make more best, animated the existing server agent, streaming protocol, message history, prompt scoring, enhanced brief, clarification flow, URL inspection, real file reads/writes, checkpoints, undo, GitHub, publishing, command execution, and responsive behavior.
- Continue using the installed AI Elements primitives for the conversation, messages, and prompt input.
- Recompose activity into one live, inspectable sequence driven only by emitted backend events: thinking, research, file reads, edits, commands, checks, and completion.
- Apply the existing RGB breathing cycle to active agent states, task progress, and the composer edge; return to cyan at rest. No fake steps, fake percentages, or decorative terminal output.
- Use stable desktop panes and a single-surface mobile switcher so overlays, plus menus, previews, and dialogs cannot clip or disappear behind the page.

## 3. Ultra model control and plan gating

- Keep Power and Max available to Pro and Premium users.
- Keep Ultra locked to Premium users and owners; Pro users see the Premium upgrade action rather than an enabled Ultra control.
- Add an Ultra model selector with:
  - `Auto — best for this task`
  - `GPT-6 Astra and more high reasoning model of gemini and claude` 
- Use only exact models verified by the authenticated Lovable AI catalogue. Do not show unavailable or invented models.
- In Auto mode, choose the strongest allowed reasoning path for the task server-side; keep billing and Ultra-run deduction server-authoritative.
- Show the selected model, the remaining monthly Ultra runs, and the higher-credit warning before submission.
- Keep free users on their connected provider key without exposing Warp credit balances.

## 4. Rebuild pricing

- Replace the current compact dark cards with a Lovable-style comparison page using the locked Black & Cyan system.
- Preserve the real checkout targets and prices:
  - Free — $0
  - Pro — $9/month
  - Premium — $14/month with 2 Ultra runs
  - 3 additional Ultra runs — $5
- Make Premium the clearest high-reasoning offer without obscuring Pro.
- Add a scannable feature comparison, clear usage explanation, polished loading/current-plan states, and the existing checkout actions.
- Keep payment and entitlement behavior unchanged except for the Ultra selector/gating described above.

## 5. Enrich documentation with visuals

- Generate a cohesive set of original Black & Cyan product illustrations for the documentation, including:
  - prompt-to-build pipeline
  - live preview and activity workflow
  - GitHub/publishing workflow
  - account security and protected provider keys
- Store the images in the project, add useful alt text and captions, and place them only where they clarify the surrounding guide.
- Restyle the documentation shell and shared typography to the new fonts and semantic tokens while keeping every existing guide and link.

## 6. Design-system cleanup

- Add Syne and Plus Jakarta Sans as local font dependencies and map them through the global theme.
- Introduce semantic studio tokens for black canvas, opaque panels, cyan action states, readable foregrounds, success, warning, and destructive states.
- Remove old dashboard-specific styles after their replacements are active.
- Replace raw page-level colors and ad-hoc glass with semantic tokens in every touched surface.
- Respect reduced motion and preserve keyboard focus, contrast, and screen-reader labels.

## 7. Verification

- Run the full TypeScript check and lint/build validation required by the project.
- Test authenticated desktop and mobile flows in the live browser:
  - dashboard prompt submission and project opening
  - model picker access for Free, Pro, and Premium states
  - normal agent streaming, real activity, stop, clarification, completion, undo
  - preview/code/activity switching and popup layering
  - Superagent navigation
  - pricing checkout buttons and Premium modal
  - documentation images and navigation
- Verify the black-hole renderer is visible, responsive, nonblank, disposed on navigation, and reduced-motion safe.
- Confirm no console errors, broken links, clipped text, overlapping controls, or stale dashboard route remains.

## Technical notes

- The supplied black-hole component references renderer files that are not present. The wrapper will be copied as requested, and the missing renderer contract will be implemented locally with the already-installed Three.js package.
- The agent backend will not be deleted. Only its presentation layer will be replaced; deleting the server flow would remove the real capabilities the rebuild must preserve.
- The current dashboard is owned by one route and two dedicated presentation components, so those components can be removed cleanly once the replacement imports are in place.