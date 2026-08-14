# Security hardening + onboarding + Power Mode

Scope: Normal Agent app only. Every control below is enforced server-side, not UI-only.

## 1. Isolated admin access

- New unlisted route `/secure-admin-access` (no nav link, excluded from sitemap.xml, added to robots.txt Disallow). The existing `/admin` page moves under this path.
- Entry requires: a real `admin` row in `user_roles` (checked server-side through `has_role`, never client state) **and** a fresh TOTP verification on every entry — an existing normal session is never enough.
- Admin session isolation: a separate short-lived admin grant (30 min inactivity) stored in an httpOnly encrypted server session cookie, minted only after TOTP passes and re-checked on every admin server function. Expiry forces real re-authentication.
- New `admin_login_log` table: timestamp, user id/email attempted, IP, user agent, outcome. Written on both success and failure.
- Rate limit on the admin entry endpoint: 5 attempts per IP per 15 minutes, tracked in a real `admin_rate_limit` table; exceeding it blocks that IP from the admin route for 1 hour and records a high-severity alert row.

## 2. Two-factor authentication (TOTP)

- Real TOTP via the auth provider's built-in MFA: enroll → QR code + secret → user enters one live code to activate.
- 10 single-use recovery codes generated at setup, shown once, stored hashed in `mfa_recovery_codes`, consumed on use.
- Mandatory for admins: no admin access at all until MFA is fully enrolled.
- Optional for regular users: dismissible "Secure your account" banner with "Remind me later".
- Login flow: after password succeeds, if a factor exists the session is not usable until the TOTP challenge is verified.

## 3. Password policy

- Provider-level (server-enforced, applies to signup, reset and change): minimum 10 characters, no low maximum (64), required uppercase + lowercase + digit + symbol, plus leaked-password checking against the Have I Been Pwned database.
- Live client-side strength meter (weak/medium/strong/excellent) on signup, reset-password and change-password forms — advisory only; the server rejects independently.
- Hashing stays with the auth provider (bcrypt); nothing custom is introduced.

## 4. New-user onboarding

- Columns added to `profiles`: `display_name` (exists), `user_role`, `referral_source`, `referral_source_other`, `onboarding_completed_at`.
- A gate in the authenticated layout: while `onboarding_completed_at` is null, every protected route redirects to `/onboarding`.
- Form: display name (required), role (5 options, required), referral source (6 options, required; "Other" requires non-empty text). Validation runs again server-side in the save function.
- Saving sets `onboarding_completed_at`; the form never appears again.

## 5. Additional patches

- RLS audit across every public table with the database linter; fix any table lacking owner/permission-scoped policies and confirm grants.
- Audit the built client bundle (not just source) for any secret-shaped string; only the publishable key may appear.
- State-changing writes stay on same-origin RPC with bearer tokens, which is not cookie-authenticated and so not CSRF-exposed; the new admin cookie gets `SameSite=Strict` + an origin check on admin actions.
- Sanitize all user-generated content rendered to other users (profiles, project names, chat) — escape on render, strip HTML on save.
- Security headers reviewed and tightened in `public/_headers` and applied to server responses: CSP, X-Frame-Options DENY on admin, HSTS, nosniff, Referrer-Policy.
- Regular-user lockout: 10 failed logins locks the account 15 minutes, tracked in `login_attempts`, with an unlock-by-email path.

## 6. Power Mode (Gemini → Mistral)

- Toggle beside the model picker in the composer and in the workspace chat.
- Real sequential chain: Gemini produces the first full draft, then Mistral Codestral receives that draft and returns a refined version; the refined output is what ships. If the second pass fails, the draft is returned with a visible note.
- Both passes get the Power Mode system instruction (production-grade structure, modern design, accessibility, complete working code, no placeholders).
- The activity box shows two real steps — "Drafting with Gemini", "Refining with Mistral Codestral" — emitted from the actual call boundaries, plus real timings.

## Technical notes

- Keys `GEMINI_API_KEY` and `MISTRAL_API_KEY` are entered through the secrets manager, read only inside server handlers. Since they were pasted in chat, treat them as exposed and rotate them after setup.
- Two items cannot be delivered exactly as written: (a) auth session tokens are managed by the auth SDK in browser storage — they cannot be moved to httpOnly cookies without replacing the auth client; the new admin grant *is* an httpOnly cookie, and XSS risk is reduced by CSP + sanitization instead; (b) the admin alert email needs a configured sending domain — until one exists, alerts are recorded in the admin log and surfaced in the admin panel.
- Verification at the end: admin route unlinked and absent from sitemap/robots, admin login blocked without TOTP, `password1` rejected server-side, onboarding appears once and persists, and gateway logs showing two distinct model calls per Power Mode build.
