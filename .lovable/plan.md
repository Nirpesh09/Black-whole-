# Ad-Free Pro and Scrolling Black-Hole Finale

## Goal

Make every paid account ad-free, while free accounts retain only compact ad strips inside the app and the existing large homepage placement. Add a cinematic scroll sequence to the dashboard after recent projects and before the free-user ad.

## Changes

1. Add one subscription-aware ad gate used by both large homepage ads and compact in-app strips.
   - Hide ads for active Pro, Premium, and owner accounts.
   - Keep current consent behavior and fixed 48–56px strips for free accounts.
   - Prevent empty ad wrappers from reserving space when an ad is hidden.

2. Add a dashboard black-hole finale between projects and the ad.
   - Reuse the existing shader renderer rather than adding a second 3D engine.
   - Create a tall scroll stage where the black hole begins as a continuation behind the prompt, descends and scales with scroll progress, then resolves into a full-width detailed cosmic scene.
   - Finish with a centered rotating black hole, “Warp Studio,” and concise product details layered for readability.
   - Respect reduced-motion preferences with a stable final composition.

3. Extend the black-hole wrapper and renderer with optional scroll-controlled focus, scale, position, detail, and motion parameters, while preserving the current dashboard background behavior.

4. Verify free and paid ad states, desktop and mobile layout, scrolling progression, final composition, nonblank rendering, and clean browser errors.

## Technical notes

- Paid status comes from the existing authenticated profile/subscription data; no pricing or checkout behavior changes.
- The scroll section uses a single observed canvas and animation-frame updates, capped pixel ratio, and full renderer disposal.
- The dashboard ad remains after the finale for free users only.
