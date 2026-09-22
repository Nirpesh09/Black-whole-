# Moonlit Dashboard Rebuild

## Goal
Rebuild `/dashboard` around the supplied dark, centered AI composer while preserving Warp’s real project creation, account controls, credits, search, and recent-project data.

## Dashboard
- Replace the current bright-blue dashboard treatment with a full-screen moonlit dark workspace inspired by the supplied component.
- Keep the dashboard header with Warp identity, project search, credit balance, theme control, and profile menu.
- Add a centered Warp AI title and short build prompt above the composer.
- Rebuild the composer from the installed AI Elements `PromptInput` primitives rather than duplicating chat controls.
- Support auto-growing text, Enter to submit, Shift+Enter for a new line, attachment selection, disabled/loading send states, and the existing real project-creation flow.
- Add the eight supplied quick actions; selecting one fills a useful full request, which the user can edit before submitting.
- Keep recent projects below the composer with their real saved live previews and working project links.
- Preserve the existing empty, loading, search, mobile, and desktop states.

## Technical details
- Use the existing TypeScript, Tailwind, shadcn, Lucide, Button, AI Elements, and route structure. No dependency installation is needed.
- Add a focused dashboard composer component under the existing component directory and compose it into the authenticated dashboard route.
- Use semantic design tokens and scoped dashboard theme variables; avoid copying the snippet’s hardcoded black/neutral palette directly.
- Do not add the broken demo route or duplicate the existing Button implementation.

## Verification
- Check project creation from typed text and from a quick action.
- Check attachment selection, keyboard submission, loading/disabled behavior, search, profile menu, and recent-project links.
- Verify desktop and narrow-mobile layouts, no horizontal overflow, no console errors, and a clean project check.
