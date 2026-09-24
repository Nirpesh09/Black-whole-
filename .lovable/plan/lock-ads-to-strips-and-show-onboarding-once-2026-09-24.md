# Lock ads to strips and show onboarding once

## Changes
- Harden the shared in-app ad wrapper so Google cannot expand it beyond a 48–56px horizontal strip, including nested ad frames and development placeholders.
- Keep the homepage’s existing large ad unchanged; every signed-in workspace, dashboard, and Superagent placement continues through the shared strip.
- Store one durable onboarding completion marker, while also preserving the account-specific marker, so session refreshes and delayed account loading never reopen the tour.
- Validate the studio, workspace, and Superagent at mobile size for oversized blank ad areas and repeat onboarding.

## Technical details
- Give the strip a fixed flex basis, strict containment, and forced descendant dimensions.
- Remove the horizontal placeholder’s inherited 120px minimum height.
- Resolve onboarding visibility only after the account identity is available, and treat either the global or account marker as completed.
