# Dashboard and Workspace Refresh

## Goal
Bring the supplied smokey WebGL background into the authenticated experience without copying the login form, then simplify the dashboard and workspace controls as requested.

## Changes
- Add a reusable, properly typed `SmokeyBackground` under the existing UI components folder, with resize handling, animation cleanup, and reduced-motion support.
- Replace the dashboard’s decorative orb background with the interactive smokey effect while preserving readable contrast.
- Keep the dashboard prompt centered and restyle it as a solid black command bar.
- Keep the user profile in the upper-right and expand its menu with the existing account, project, usage, settings, and plan destinations.
- Make free accounts default to “Connect your own provider”; Power and Max remain visibly locked until the account is eligible.
- Make the workspace chat surface black and add a persistent top control with Chat, Preview, and Reset. Reset will return the visible workspace layout to Chat without deleting project history or source files.

## Technical details
- Use the existing TanStack Start, TypeScript, Tailwind, shadcn components, Lucide icons, and authentication/profile data already present.
- Avoid adding dependencies because `lucide-react` is already installed.
- Reuse existing real project and account data; no placeholder projects, usage, or profile state.
- Verify type safety and test dashboard/workspace interactions in the browser at desktop and mobile widths.
