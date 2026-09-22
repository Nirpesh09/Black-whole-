# Direct-build agent and current dashboard repair

## Goal
Make the normal builder act immediately without exposing its internal plan, restore a distinct Superagent destination, replace the stale dark dashboard with the current bright studio, and keep collaboration fully inside Warp.

## Changes

1. **Direct builds with hidden internal planning**
   - Keep the agent’s internal analysis and ordered plan for build quality, but stop rendering plan cards or approval controls in normal and Plan modes.
   - Make Plan mode produce an inspectable written recommendation without blocking later direct edits; Build mode analyzes, plans internally, and writes in the same run.
   - Preserve real streamed steps, files, checks, checkpoints, undo, follow-up changes, preview, GitHub, and publishing.

2. **One polished, truthful activity surface**
   - Restore the RGB breathing glow immediately after sending, then transition into a single live checklist driven only by real server events.
   - Keep elapsed time, running/completed/error states, file rows, activity details, retry/regenerate, copy, feedback, undo, and full-sentence follow-up actions.
   - Remove redundant visible plan output and generic loading treatments.

3. **Bright current dashboard**
   - Replace the retired moonlit dashboard shell with one bright opaque engineering-studio dashboard.
   - Keep a centered build prompt, animated example prompts, account/credits/search, in-app invitations, and up to six real recent-project thumbnails.
   - Add a clear Superagent action that opens the distinct Superagent screen.
   - Remove dashboard modules that become unused after the replacement, while retaining any shared module still used elsewhere.

4. **Distinct Superagent destination**
   - Stop `/agent` from redirecting to the latest normal workspace.
   - Restore an actual Superagent home inside its existing protected shell, with its own identity and links to research, connectors, files, memory, and settings.
   - Keep the normal project builder at `/workspace/:projectId`; Superagent and normal builder no longer impersonate each other.

5. **In-app collaboration only**
   - Keep invitation creation, acceptance, roles, shared projects, chat access, and history access inside Warp, matched to the invitee’s signed-in email.
   - Remove copy implying an external email or sender domain is required. No outbound invitation email is added.

6. **Agent-only terminal execution**
   - Remove the visible Terminal tab and command input from every workspace viewport.
   - Retain the authenticated isolated sandbox endpoint for agent-owned command execution only; users see truthful command activity/results in the agent timeline rather than a raw terminal.

7. **Popup and action repairs**
   - Render the composer “+” menu above clipping containers with an opaque, high-priority layer and viewport-safe placement.
   - Keep change, retry, preview, publish, share, GitHub, history, reset, copy, feedback, and undo controls reachable without overlapping.

## Verification
- Run the project typecheck and focused verification script.
- In a signed-in live browser, verify desktop and mobile dashboard layouts, `/agent` staying on Superagent, workspace tabs excluding Terminal, the “+” menu remaining visible, and no console or horizontal-overflow errors.
- Run a low-cost direct edit prompt and confirm there is no approval card, the RGB breathing state appears first, real activity follows, and the edit reaches preview.
