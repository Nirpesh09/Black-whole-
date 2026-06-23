# Cosmic AI — Build Plan

A premium, ultra-modern dark AI website builder. Real AI agent generates complete self-contained websites, previews them live, and publishes to `name.cosmic.host`.

## Scope reality check
- **Fully real:** auth, credits, project/chat history, the AI agent (thinking → clarifying questions → action plan → working file-tree animation → generated site), live preview + code view, settings, showcase from real published projects, the publish flow + "Made with Cosmic" badge.
- **Interpreted deliverable:** the agent generates **complete, self-contained sites** (one rich HTML document with embedded CSS/JS, optionally multi-"file" displayed in the tree but bundled for preview). A literal multi-file React-app deployer (a full Lovable clone) is the platform you're building inside and is out of reach for a single generated app — this is the strongest version that genuinely works end-to-end.

## Tech
TanStack Start + React + Tailwind v4, Framer Motion (animations/transitions), Lucide React (icons), Lovable Cloud (auth, DB, storage), Lovable AI Gateway (`google/gemini-3-flash-preview`) via a server function for all agent logic.

## Design system
- Deep black `#0A0A0A` base, layered near-black surfaces, cosmic violet→cyan glow accents. Semantic tokens only, defined in `src/styles.css`.
- Fonts via `@fontsource`: **Outfit** (headings/logo) + **Inter** (body).
- Subtle animated cosmic background (slow gradient-mesh / drifting dust) using Framer Motion + CSS, GPU-light. Glowing focus borders, micro-interactions, page transitions.
- Pure, clean, spacious home page (Emergent.sh-style clarity) — not heavy/blue.

## Routes
```
/auth                  Login/Signup (email+pw toggle, Continue with Google), glowing Cosmic logo
/                      Home: animated bg, centered glowing Prompt Bar (+ file/image attach), suggestion chips, profile dropdown
/workspace/$projectId  50/50 split: chat+agent (left) | live preview/code toggle (right) + history sidebar
/settings              Sidebar tabs: Account, Billing, API Keys, Appearance
/showcase              Grid of real published projects
/p/$slug               Public published site view (cosmic.host target) with badge
```
Auth-gated routes live under `_authenticated/`. `/auth`, `/showcase`, `/p/$slug` are public.

## Backend (Lovable Cloud)
Tables (RLS + grants, roles in separate `user_roles` table):
- `profiles` — id→auth.users, display_name, avatar, plan (`free`/`pro`).
- `credits` — user_id, balance, last_daily_grant_at. Signup grants **10**; daily login top-up to **+5** (capped logic server-side).
- `credit_ledger` — debits/credits with reason (prompt analysis cost based on prompt length + estimated work).
- `projects` — id, user_id, name, slug, status, published bool, published_html, created/updated.
- `messages` — project_id, role, content, parts (action plan, tool/file events) as JSONB, ordered.
- `showcase` view/query — published projects only (auto-populates `/showcase`).
- `api_keys` — user_id, provider, encrypted key (user's own AI keys from Settings).

## AI agent (server function, streaming)
Single `agent` server function with a competent, friendly developer persona that runs a structured loop:
1. **Analyze prompt** → decide if clarifying questions are needed; return 2–4 targeted questions with suggested options.
2. **Clarifying UI** — user can: tick/edit options + send manually, OR hit **Auto-answer** (AI fills best options) → send.
3. **Action Plan** — emit a bulleted plan into chat before building.
4. **Working state** — stream simulated-but-real file/step events ("Creating components/Header.tsx…") rendered as an animated terminal / file tree.
5. **Generate** the complete self-contained site; store as `published_html` draft; render in preview iframe (`srcdoc`) with a Code view toggle.
- Credits debited per submission based on analyzed prompt length/complexity; block when balance is 0 with a clear billing message (`402`/empty handling).
- Animated agent status text swaps (Thinking… → Planning… → Working… → Done) like Replit/Lovable agents.

## Publish system
- Publish dialog: user picks a **name** → site goes live at `name.cosmic.host` style slug, served at `/p/$slug` (real, shareable).
- **"Made with Cosmic" badge** fixed bottom-right of every published preview:
  - Owner viewing + Free plan: badge shown, not removable; tooltip explains it's removable on Pro.
  - Pro plan: badge hidden.
  - Other visitors clicking it → redirect to the Cosmic marketing/home site.
- Showcase auto-lists published projects.

## Build order (one pass)
1. Enable Lovable Cloud; create schema, RLS, grants, roles, triggers (auto-profile + signup credit grant).
2. Design tokens + fonts + cosmic animated background component.
3. Auth page (email/pw + Google via Lovable broker) + auth gate.
4. Home page (prompt bar, attach, chips, profile dropdown) with entry→workspace transition.
5. Workspace: chat panel, agent streaming + states, preview/code toggle, history sidebar.
6. Credits wiring + daily grant logic.
7. Settings (4 tabs incl. user API keys).
8. Publish flow + badge logic + `/p/$slug` + `/showcase`.
9. Verify end-to-end (auth → prompt → questions → plan → build → preview → publish) with a live browser pass.

## Technical notes / caveats
- All AI + secrets stay server-side (`LOVABLE_API_KEY`); user-supplied keys stored encrypted, used server-side only.
- Generated sites are sandboxed self-contained HTML in an iframe (`sandbox` attrs) for safety.
- Google sign-in uses the Lovable OAuth broker; `configure_social_auth` enabled in the same step.
- Framework is TanStack Start (not Next.js) — same React/Tailwind/Framer Motion/Lucide stack you specified.
- Reference image wasn't attached; I'll match your written spec for home/login. Re-upload it if you want pixel-level matching.
