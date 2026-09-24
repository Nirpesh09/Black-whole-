# Black Hole Dashboard and Homepage Rebuild

## Goal
Make the signed-in studio a focused black-hole canvas with one central composer, move project browsing into the profile menu, and rebuild the public homepage as a fully black Black Hole experience with the supplied logo and comparison section.

## Changes
1. Rebuild the signed-in dashboard.
   - Use the existing animated singularity/WebGL experience as the full-screen background.
   - Keep only the top identity/profile controls and one centered prompt composer with Build/Plan, reasoning, model, attachment, and submit controls.
   - Remove project cards, search, onboarding, invites, ads, and the scrolling finale from the dashboard itself.
   - Move recent project browsing to a dedicated Projects page and link it from the profile menu.

2. Replace the brand logo everywhere.
   - Store the supplied high-resolution black-hole image as the canonical app asset.
   - Update the shared logo and brand lockup so navigation, dashboard, menus, and other existing logo placements use it consistently.

3. Rework the public homepage.
   - Convert all homepage sections, navigation, typography, dividers, cards, and footer to a black visual system.
   - Remove the existing subscription pricing section from the homepage; the separate Pricing page remains available.
   - Add a responsive annual model-cost comparison before the scrolling company strip, based on the supplied chart.
   - Remove Freebuff, make Black Hole the first row with a distinctive “B” logo treatment, then retain OpenCode, Codex, Cursor, Claude Code, and Devin.

4. Verify the result.
   - Check desktop and mobile layouts, prompt submission, Projects navigation, logo clarity, WebGL rendering, chart readability, and browser errors.

## Technical notes
- The supplied HTML upload is only the animation-loop fragment, so the complete existing Singularity Horizon renderer will provide the requested live dashboard background while preserving the supplied behavior.
- The supplied black-hole image is 1024×1024; it will be served at native high quality without artificial upscaling.
- Existing project creation, model gating, plan/reasoning preferences, and profile behavior remain unchanged.
