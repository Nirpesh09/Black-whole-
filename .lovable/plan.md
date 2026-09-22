# Elevated Studio Workspace Rebuild

## Goal
Rebuild the complete Warp workspace as a bright, opaque engineering studio: calm, readable, professional, and grounded in real agent activity rather than decorative effects.

## What will change

1. **Coherent light workspace shell**
   - Replace hardcoded black chat and preview surfaces with white and cool-gray semantic surfaces.
   - Apply Space Grotesk headings and DM Sans body text across the workspace.
   - Use cobalt for active work, green for verified completion, amber for warnings, and red for failures.
   - Remove translucency, gradients, glow-heavy decoration, and unstable contrast from workspace controls.

2. **Desktop layout based on the selected direction**
   - Build a compact, opaque top bar with project identity, history, GitHub, publishing, credits, and profile controls.
   - Use a stable narrow conversation rail beside a flexible work canvas.
   - Preserve Preview, Code, Terminal, Plan, and Activity views with clearer tabs and status hierarchy.
   - Keep full-screen and focused-pane controls without overlapping content.

3. **Readable agent conversation**
   - Restyle real user messages, streamed responses, plans, clarifications, errors, and completion summaries.
   - Rebuild the composer as an opaque, high-contrast control with Build/Plan mode, paid model gating, connected-provider choice, URL detection, attachments, stop, and send.
   - Preserve conversation history, first-prompt recovery, undo, follow-up suggestions, and real streaming behavior.

4. **One canonical execution presentation**
   - Keep the current real activity data model and consolidate its presentation into a consistent chronological ledger.
   - Show real status, duration, file operations, command/tool details, screenshots, checkpoint evidence, verification, and errors.
   - Use restrained motion only for active work and transitions; honor reduced-motion preferences.

5. **Responsive mobile workspace**
   - Replace compressed side-by-side panes with one full-width surface at a time.
   - Add persistent Chat, Preview, Code, Activity, and Terminal navigation.
   - Keep the composer reachable above mobile browser controls and prevent horizontal overflow.

6. **Contained overlays and menus**
   - Make the project switcher, dialogs, and menus opaque, viewport-aware, and layered through a shared stacking system.
   - Ensure menus never clip behind the preview or obscure unrelated controls.

## Technical details
- Use semantic Tailwind v4 tokens in `src/styles.css`; no hardcoded black/white workspace styling in components.
- Refactor the oversized workspace route and chat presentation into focused UI pieces while preserving existing server, auth, project, GitHub, publishing, terminal, and billing behavior.
- Retain the existing activity parser as the source of truth; remove legacy activity UI only after confirming it is not used by another route.
- Do not embed the uploaded screenshots; they remain visual references only.

## Verification
- Run TypeScript validation.
- Test an authenticated workspace at desktop and mobile widths.
- Verify chat submission and streaming state, all workspace tabs, project switching, plan/activity opening, terminal visibility, dialogs, focus/fullscreen controls, and mobile navigation.
- Check screenshots for contrast, clipping, overlap, empty states, and horizontal overflow.
- Confirm no new browser console errors.
