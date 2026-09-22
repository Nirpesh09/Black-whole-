# Bright, Focused Dashboard and User Emails

## Goal
Make the dashboard bright and minimal: a centered prompt bar, followed only by the user’s recent projects with real visual thumbnails. Replace the orange smoke with a restrained blue background effect.

## Dashboard
- Change the dashboard to a bright, high-contrast background with a subtle blue-only animated accent.
- Keep the existing top bar and account menu.
- Keep one centered black prompt bar as the primary action.
- Remove the greeting headline, framework chips, suggestion sections, metrics, charts, profile panel, usage rail, projects table, community strip, and other dashboard sections.
- Below the prompt, show only recent projects, newest first.
- Render each project’s saved generated page as a sandboxed live thumbnail, rather than spending AI/image credits on decorative thumbnails.
- Show a clear empty state when the user has no generated projects.
- Tune the layout for narrow mobile screens like the supplied screenshot and for desktop.

## Email notifications
- Set up branded app-email infrastructure after a sender domain is connected.
- Add one-recipient emails for these expected events:
  - Welcome after account creation.
  - Build completed for the project owner.
  - Project published for the project owner.
- Use event-based idempotency so retries cannot send duplicate messages.
- Keep authentication and user data protected; email sends happen through authenticated server flows.
- Product-update campaigns will not use the app-email system. They require a dedicated marketing email service because bulk/promotional email is not supported here and mixing it with user-triggered emails harms deliverability.

## Credit-conscious implementation
- Reuse saved project HTML for thumbnails; do not generate new thumbnail images.
- Reuse the current dashboard, project, authentication, and build-completion flows.
- Avoid new visual-generation requests and unnecessary dependencies.

## Verification
- Check the simplified dashboard at desktop and mobile sizes.
- Confirm only blue accents appear in the background.
- Confirm recent project thumbnails display their actual saved output and open the correct project.
- Confirm each supported email trigger queues only one message for its intended user.
- Confirm the project remains type-safe and existing build/chat behavior is unchanged.

## Required user action
Sending branded emails requires a real sender domain you own. No email domain is configured yet, so email delivery will remain pending until the domain setup is completed.
