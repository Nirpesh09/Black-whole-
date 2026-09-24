# Singularity Horizon Homepage Hero

## Goal
Replace the current homepage opening with the supplied raw-WebGL singularity experience, while keeping Black Hole’s navigation and website-builder prompt clear and usable.

## Changes
1. Add a self-contained `SingularityHorizon` component based on the supplied WebGL2 implementation.
   - Render the instanced accretion disk, occluding event horizon, photon rim, Doppler colour, turbulence, state transitions, and drag-to-orbit interaction.
   - Reconstruct the missing React layout around the canvas with a restrained technical HUD, state title, system readouts, interaction hint, and a polished non-WebGL fallback.
   - Cap rendering density, resize safely, restore lost WebGL contexts, release GPU resources, and render a static frame when reduced motion is enabled.

2. Replace the existing homepage hero background with the new singularity.
   - Keep the fixed navigation above it.
   - Place the existing headline, supporting line, prompt composer, category shortcuts, and example action over the scene with deliberate contrast and responsive positioning.
   - Use the Black Hole name and cinematic cyan/amber/red state accents without changing the rest of the homepage sections.

3. Refine the hero for desktop and mobile.
   - Ensure the black hole remains visible behind—not hidden by—the prompt.
   - Keep all controls within the viewport, prevent clipping and horizontal overflow, and preserve touch dragging without blocking page scrolling.
   - Use semantic page tokens for the surrounding interface and accessible labels for visual-only readouts.

4. Verify the result in the browser.
   - Confirm a nonblank WebGL scene, cycling states, drag interaction, readable prompt controls, reduced-motion behavior, mobile framing, and clean console output.

## Technical notes
- The route remains client-only, matching the existing homepage setup.
- The supplied renderer stays dependency-free and uses one instanced disk draw, so no new package is required.
- The existing public homepage content and ad placement below the opening remain unchanged.
