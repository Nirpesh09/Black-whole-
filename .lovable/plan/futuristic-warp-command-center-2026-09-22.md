# Futuristic Warp Command Center

## Goal
Rebuild the signed-in experience into a professional, black architectural workspace: a rich dashboard composer, clear plan/build and reasoning controls, correct paid/free access, complete coding settings, faster Google entry, and an isolated external project terminal.

## Dashboard
- Replace the current moon-themed presentation with a near-black command-center layout using depth, fine borders, glass, controlled reflections, and precise motion rather than decorative AI-style cards or gradients.
- Keep the Warp identity, project search, credits, theme/account controls, and real recent project previews.
- Add a rotating animated line of example build requests above the composer. Color appears only inside this animation; the surrounding interface remains black, graphite, silver, and white.
- Rebuild the composer as a layered glass surface with attachment support, editable prompt text, keyboard submission, loading state, and the existing real project-creation flow.
- Put Build/Plan and reasoning level directly in the composer.
- Paid users and the owner can choose Power or Max. Free users see only their connected provider model or a prominent “Connect your own” action—never an unusable Power/Max selection.
- Keep recent projects visually secondary, showing real saved previews and working links.

## Settings
- Reorganize settings into the complete controls needed for a coding product: account, security, billing and usage, AI providers, build defaults, GitHub/source control, publishing, notifications, appearance, and data/privacy.
- Reuse real provider, GitHub, publishing, subscription, profile, and security flows already present; do not add fake switches.
- Remove or replace misleading settings that are disconnected from actual model and reasoning behavior.
- Persist build mode, reasoning level, and model/provider defaults and apply them to workspace runs.
- Upgrade secret handling so sensitive user values use the existing encrypted provider-secret pattern rather than reversible encoding.

## Isolated terminal
- Replace the owner tool’s direct host command execution with per-project E2B sandboxes.
- Stream stdout and stderr, enforce time and output limits, log outbound network activity where the provider exposes it, reject dangerous commands before execution, and bind every run to an authenticated project owner.
- Keep command history and status visible in the workspace without claiming a command ran unless E2B confirms it.
- The app will be prepared for E2B, but live command execution remains disabled until an E2B API key is securely connected.

## Authentication and security
- Keep onboarding for first-time Google users.
- Remove avoidable duplicate session checks and navigation delays while retaining verified-user checks and the onboarding gate.
- Route Google users as soon as the authenticated session is available, then perform onboarding/profile work without redundant round trips.
- Apply enrolled MFA checks consistently to Google and password sign-in.
- Replace hardcoded client-side owner exceptions with server-verified roles/ownership for model and admin access.
- Harden the high-privilege command path, redirects, rate limits, audit records, and session-sensitive actions; security will not be weakened merely to make sign-in feel faster.

## Cleanup
- Delete only the 15 confirmed unused legacy dashboard files. Keep shared `count-up.tsx` because the public homepage uses it.
- Consolidate dashboard tokens and remove obsolete theme code after all imports are migrated.

## Technical details
- Continue using TanStack Start, Lovable Cloud auth/database, Tailwind v4 tokens, shadcn controls, AI Elements, Lucide, and Motion.
- Use server-side enforcement for paid modes, provider ownership, reasoning settings, terminal access, and admin permissions.
- E2B is the default external sandbox because it provides isolated ephemeral environments and streamed command output; its credential will be stored securely, never in source.
- Preserve existing project creation, previews, credits, checkout, provider connections, onboarding, and workspace history.

## Verification
- Test free, paid, and owner composer states; Build/Plan, reasoning, Power/Max, connected providers, attachments, keyboard submission, and project creation.
- Test every settings section only against real saved behavior.
- Test Google sign-in for returning and first-time users, onboarding redirect, MFA, sign-out, and protected-route back navigation.
- Test terminal denial, ownership isolation, timeout, stdout/stderr streaming, cancellation, and unavailable-provider states.
- Check desktop and narrow mobile layouts, recent previews, search, menus, overflow, console/network errors, and project checks.
