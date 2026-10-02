# Black Hole (warpai) — Full Repository Analysis

> Complete read-through of every context page, route, server module, migration and doc in this repo.
> Verified by installing dependencies, type-checking, linting, booting the dev server and fetching every public route.
> Analysis date: 2026-09-30 · Commit analysed: `a3e74e7` · Branch: `arena/01a0f1fc-warpai-2caaa8fd`

---

## 0. Health check performed (all real, not assumed)

| Check | Command | Result |
|---|---|---|
| Dependencies | `npm ci` | ✅ 953 packages, 42 bins — **but only after fixing the lockfile** (see F-01) |
| Types | `tsc --noEmit` | ✅ 0 errors |
| Lint | `eslint .` | ❌ **4,170 problems** (4,125 errors, 45 warnings) |
| Dev server | `npm run dev` | ✅ Boots on `:3000` in ~2.4 s |
| Public routes | `curl` × 12 | ✅ All 200 — ❌ but `/` server-rendered only a spinner (F-03, **now fixed**) |
| Security headers | `curl -I /` | ❌ **None** of the documented headers are present (F-05) |

---

## 1. What this repository actually is

An **AI website builder** — the user types a plain-English brief, an agent researches / plans / writes files / verifies / publishes a real website. It has been through **at least four product identities**, and all four are still visible in the code:

| Identity | Where it survives | Files |
|---|---|---|
| **Warp / WarpAI** | `WarpLogo.tsx`, `WARP_PLANS`, `WARP_MODELS`, `warp-master.*`, `warp-agent.*`, `/warp-master`, `twitter:site @warpai`, `WARP'S TOTAL LIABILITY` in `/terms` | 35 |
| **Cosmic AI** | `src/components/cosmic/*` (14 files), `MadeWithCosmic`, `CosmicLogo`, `--color-cosmic`, `warp_cookie_consent` | 10 |
| **Black Hole** | Current brand — `blackwhole.online`, 96 files, all `<title>` tags | 96 |
| **Lovable platform** | `AGENTS.md`, `.lovable/plan/*` (18 plans), `integrations/lovable`, `/.lovable.oauth.consent`, `/.mcp/*` | 19 |

**Scale:** 417 tracked files · ~49,800 lines of TS/TSX in `src` + `server` · 38 routes · **188 server functions** across 30 `*.functions.ts` modules · 19 Postgres tables · 25 Supabase migrations · 7 Drizzle migrations.

### Stack
TanStack Start (SSR, file-based routing) · React 19 · Vite 8 · Tailwind CSS v4 · Radix/shadcn (new-york) · Framer Motion + `motion` · TanStack Query v5 · Supabase (Auth + Postgres + RLS) · Stripe (Checkout + webhooks + 2 edge functions) · Vercel AI SDK v6 (`ai`, `@ai-sdk/openai`) · `@google/genai` · E2B code interpreter · SimpleWebAuthn (passkeys/biometrics) · Three.js · React Email · Nitro (`preset: vercel`).

---

## 2. Architecture map

```
Browser ── TanStack Start (React 19 SSR, file routes)
   │
   ├── src/routes/*.tsx ................ 22 public routes
   ├── src/routes/_authenticated/*.tsx .. 19 protected routes
   ├── src/routes/api/build-chat.ts ..... 1,800-line streaming agent endpoint (the product core)
   ├── src/routes/api/superagent-chat.ts  Superagent endpoint
   └── src/routes/[.mcp]/* .............. MCP tool surface (5 tools)
   │
   ├── src/lib/*.functions.ts ........... 188 createServerFn (Zod .inputValidator)
   ├── src/lib/*.server.ts .............. server-only (AI gateway, crypto, power mode, research)
   │
   ├── Supabase Postgres + Auth + RLS ... 19 tables, service-role bypass via client.server.ts
   ├── AI providers ..................... Lovable gateway (Power/Max/Ultra) or BYOK (8 providers)
   ├── E2B .............................. isolated sandbox for run_command
   ├── Tavily ........................... live web search
   └── Stripe ........................... checkout + webhook edge functions
```

### The build pipeline (`api/build-chat.ts`) — genuinely well engineered
26 real tools exposed to the model: `set_phase`, `score_prompt`, `enhance_prompt`, `analyze_request`, `propose_plan`, `ask_clarification`, `web_search`, `check_site_online`, `browse_website`, `verify_preview`, `fetch_url`, `list_files`, `read_file`, `run_checks`, `run_command`, `project_map`, `search_code`, `find_references`, `diagnose`, `list_checkpoints`, `restore_checkpoint`, `update_tasks`, `apply_patch`, `rename_file`, `build_website`.

Strong points worth protecting:
- **No simulated progress.** `verifyAssetsAndLinks()` actually fetches every external asset URL and resolves every relative link against the real file set (`build-chat.ts:73`).
- **Durable files.** Generated files are persisted as rows in `messages` keyed by `file_set_id`, not held in chat metadata (`build-chat.ts:325`) — this was an explicit lesson recorded in `.agents/memory/normal-agent-execution.md`.
- **Server-side gating.** Pro/Premium/Ultra checks, BYOK decryption and Ultra-credit deduction all happen in the handler, never in the browser (`build-chat.ts:238-320`).
- **Intent boundary.** A conversation turn never gets code-writing tools; `canBuild = intent === "code_generation" && !planMode` (`build-chat.ts:378`).
- **Path traversal guard.** `normaliseProjectPath()` rejects absolute paths, `..` segments and NUL bytes.

### Model catalogue (`src/lib/ai-models.ts`)
| Mode | Gateway model | Gate | Refine pass |
|---|---|---|---|
| Power | `google/gemini-3.6-flash` | Pro | no |
| Max | `openai/gpt-5.4` | Pro | yes |
| Ultra · Auto | `openai/gpt-6-astra` | Premium + 1 metered Ultra credit | yes |
| Ultra · GPT-6 Astra | `openai/gpt-6-astra` | Premium + 1 metered Ultra credit | yes |
| BYOK | `connection:<id>:<model>` | Free — 8 providers, real verification call, AES-256-GCM at rest | n/a |

---

## 3. Feature inventory (what already exists)

**Public:** landing `/`, `/auth`, `/pricing`, `/showcase`, `/people`, `/about`, `/contact`, `/faq`, `/guides/how-to-build-a-website-with-ai`, `/docs` + 10 doc pages, `/privacy`, `/terms`, `/adsense-policy`, `/p/$slug` (published sites), `/u/$username` (public profiles), `/sitemap.xml`, `/forgot-password`, `/reset-password`, `/success`.

**Authenticated:** `/dashboard` (Singularity-Horizon WebGL studio composer), `/workspace/$projectId` (chat-first → split on verified build; preview / code / activity / changes / tasks), `/projects`, `/agent` + 7 sub-routes (Superagent: chat, commands, connectors, files, memory, settings), `/warp-master` (owner console: 862-line server module with `run_shell`, `run_sql`, `git_commit_push`, `delete_users`…), `/settings`, `/usage`, `/profile`, `/badges`, `/onboarding`, `/secure-admin-access`.

**Systems:** credits + `credit_ledger`, Stripe subscriptions (free/pro/premium + Ultra packs), referrals (`REFERRAL_BONUS = 50`), badges/rewards, project collaborators, checkpoints/restore, GitHub push + sync, Vercel publish, moderation + fraud flags, WebAuthn biometrics, TOTP 2FA + recovery-code hashes, breach-checked passwords, login-attempt logging, rate limiting, admin device approval, AES-256-GCM provider-key vault, MCP server, React Email templates, AdSense (consent-gated), PostHog (consent-gated), cookie banner.

---

## 4. Findings

Graded by impact. Every item has file/line evidence and is directly fixable.

### 🔴 CRITICAL

**F-01 · The committed lockfile points at an unreachable private registry.**
`package-lock.json` had **184** `resolved` URLs on `http://package-firewall.replit.internal/npm/` and 2 on `package-firewall.replit.local`. Anyone outside Replit — CI, Vercel, a new machine, this sandbox — gets `ENOTFOUND`, a half-written `node_modules`, and `npm error Exit handler never called!`. I rewrote them to `https://registry.npmjs.org/` locally (integrity hashes untouched, they still verify) and the install then succeeded in 24 s. **This change is currently uncommitted.**

**F-02 · Published user sites run same-origin with the app → account takeover.**
`src/routes/p.$slug.tsx:42` renders untrusted, AI-generated HTML with `sandbox="allow-scripts allow-same-origin"`. With `srcDoc` + both flags, the framed document inherits `blackwhole.online`'s origin, so any script inside a published site can reach `window.parent`, read the Supabase session out of `localStorage`, and call server functions as the visitor. `src/routes/showcase.tsx:90` compounds it by nesting `/p/{slug}` with the same flags on a public, crawlable gallery page.
The correct pattern already exists in this repo — `workspace.$projectId.tsx:355` uses `sandbox="allow-scripts allow-forms allow-modals"` (no `allow-same-origin`). Public pages should match, or serve published sites from a separate sandbox domain.

**F-03 · The homepage server-renders nothing but a loading spinner.**
`src/routes/index.tsx:24` — `if (loading || user) return <spinner/>`, and `useAuth()` initialises `loading: true` (`src/hooks/use-auth.ts:8`). SSR therefore emits only:
```html
<div class="flex min-h-screen items-center justify-center bg-[#FDFBF7]">
  <div class="animate-spin w-8 h-8 border-4 border-[#14532D] …"></div>
</div>
```
Verified: `/` returns **5,762 bytes / 1,984 body chars** while every other page returns 20–33 KB. The single most important marketing + SEO surface of the product is invisible to crawlers, and real users stare at a blank cream page until Supabase resolves. The route also has **no `head()`** — it inherits the root meta, so there is no canonical, no per-page OG image, no `og:url` for `/`.

### 🟠 HIGH

**F-04 · The homepage sells a different product.**
`src/routes/index.tsx` is a green-and-cream landing page for a **whiteboard/canvas app**, not an AI website builder:
- "Where ideas **take root**", "**Cultivate** your workflow", "Start **mapping** free"
- Features: **Infinite Canvas**, **Real-time Sync**, **Zen Mode**
- "Intuitive drag-and-drop mechanics", "Export to high-res **PDF or PNG**"
- "Your first **3 boards** are on us, forever" · "save your **boards** and invite your team"
- Fake trust bar (Nordic./OAK&CO/Lumina/Vertex), stock Unsplash meadow photos, invented testimonial
- **No prompt bar at all**, contradicting `README.md`'s core requirement and `.lovable/plan/singularity-horizon-homepage-hero-2026-09-24.md`, which specifies the Singularity Horizon hero + prompt composer. That component is now only used on `/dashboard` — the homepage work was lost or reverted.
- It also ships a second, duplicate auth modal (`AuthModal`, ~110 lines of inline styles) alongside the real `/auth` route, and hardcodes green `#14532D` (48 occurrences) that exists nowhere else in the design system.

**F-05 · Documented security headers do not exist in production.**
`public/_headers` is a Cloudflare Pages / Netlify convention. The deploy target is **Vercel** (`nitro.preset = "vercel"`, no `vercel.json`, no Nitro `routeRules`). Verified with `curl -I /`: the response carries only `content-type`, `Vary` and `Date` — no CSP, no HSTS, no `X-Content-Type-Options`, no `X-Frame-Options`, no `Referrer-Policy`, no `Permissions-Policy`. `DOCS.md §14` and `docs.security.tsx` both assert these are applied.
Secondary bug: even inside `_headers`, the CSP block is scoped to the `/` path only, so every other route would be uncovered if the file were honoured.

**F-06 · The app can silently connect to the wrong database.**

> **RESOLVED 2026-10-02 — the canonical project is `eaeluuiwakbgtcdlytia`, not `mwefmfjwdhwmvqpygftd`.**
> The `mwefmfjwdhwmvqpygftd` project referenced by `supabase/config.toml` / `.replit` was **deleted** from Supabase
> (its hostname no longer resolves). Every build that pointed at it produced a fully broken app: no login
> (the auth fetch failed and surfaced as a bare `"{}"` error), no data. The live project holding all real
> users, projects, subscriptions and the 25-applied migrations is `eaeluuiwakbgtcdlytia`. `supabase/config.toml`,
> `.replit` and the `vite.config.ts` fallback key now point there. **Do not "fix" them back to
> `mwefmfjwdhwmvqpygftd` or a `sb_publishable_…` key for a deleted project.**

Two different Supabase projects are referenced:
- `supabase/config.toml:1` and `.replit` → **`mwefmfjwdhwmvqpygftd`** with a new-format `sb_publishable_…` key (this is where all 25 migrations target).
- `vite.config.ts:30-40` bakes a hardcoded fallback → **`eaeluuiwakbgtcdlytia`** with a legacy JWT anon key, injected via `define` into `import.meta.env.VITE_SUPABASE_URL`.

Confirmed live: the running dev server serves `VITE_SUPABASE_URL: "https://eaeluuiwakbgtcdlytia.supabase.co"` and the old JWT. Because `define` replaces the expression unconditionally, any build that lacks real env vars quietly talks to the **stale** project instead of failing loudly. `replit.md` and `DOCS.md §5` also document the wrong project ID and the wrong variable names (`VITE_SUPABASE_ANON_KEY` vs the `SUPABASE_PUBLISHABLE_KEY` the code actually reads first).

**F-07 · The credit / pricing story contradicts itself in five places.**
| Source | Free plan says |
|---|---|
| `src/lib/user.functions.ts:11-15` | **500 credits / month** (pro 2000, premium 3500) |
| `src/routes/docs.credits.tsx:53` | "a **daily** credit allowance that refreshes **every day**" (4 more "daily" mentions, no number) |
| `DOCS.md:230` | "**10** credits / **month**" |
| `src/lib/plans.ts` (rendered on `/pricing`) | "**3 websites**" |
| `README.md` | "credit system **daily:5** Start up:**10**" |

`.agents/memory/rebuild-2026-07.md` records the switch to 500/monthly and notes `last_daily_claim` was **repurposed** to store `YYYY-MM` — but the docs pages were never updated. A user reading `/docs/credits` gets materially wrong information about what they're paying for.

**F-08 · Premium subscribers still see the "Made with" badge.**
`src/components/cosmic/made-with-cosmic.tsx:24` — `if (plan === "pro") return null;`. Premium (`$14/mo`, a strict superset of Pro) is not covered, so the highest-paying tier keeps the badge that Pro removes. Everywhere else the codebase treats Premium ≥ Pro (`ai-models.ts:canUseModel`, `plans.ts:isPremiumPlan`).

### 🟡 MEDIUM

**F-09 · The default font is never loaded.** `src/styles.css:43-44` sets `--font-sans`/`--font-display` to `"Cormorant Garamond", Georgia, serif` (also `:568`). No `@fontsource/cormorant-garamond` import, no Google Fonts link — the package imports Inter, Outfit, Space Grotesk, DM Sans, Syne and Plus Jakarta Sans. Every page **outside** `.workspace-root` (which overrides to Plus Jakarta Sans / Syne at `:159-160`) silently renders in **Georgia**. That's 20 of 38 routes, including `/`, `/auth`, `/privacy`, `/terms`, `/showcase`, `/people`, `/faq`, `/contact`.

**F-10 · Five competing colour systems.** Orange `#F2532A` (Warp — 54 uses, still the PWA `theme_color`, `msapplication-TileColor` and the JSON-LD brand colour), green `#14532D` (homepage only — 48), cyan `#38d9f5` (`.workspace-root` studio), indigo `#6366F1` (`/success`, `/forgot-password`, `/warp-master` — 62+13), and a light-purple `:root` primary `oklch(0.52 0.22 295)`. Plus 93 uses of `#1A1A1A` and 90 of `#6B6B6B` that match no token. Result: `/` is cream-green, `/auth` is orange-on-white, `/docs` and `/pricing` are near-black cyan, `/success` is indigo — four different products in one flow.

**F-11 · Theme coverage is inconsistent.** Only 8 of 22 top-level routes and 5 of 19 authenticated routes apply `.workspace-root`; the rest inherit the light purple `:root`. Nested agent routes are fine (they inherit from `agent.tsx`), but `/usage`, `/badges`, `/profile`, `/onboarding`, `/warp-master`, `/secure-admin-access` do not.

**F-12 · 20 real product components are dead code** (imported nowhere):
`cosmic/agent-status.tsx` (506 lines — the entire 4-phase Lovable animation spec from `.agents/memory/rebuild-2026-07.md`), `agent/ThinkingSequence.tsx` (324), `agent/FloatingPlan.tsx`, `agent/PlanPanel.tsx`, `cosmic/plugins-dialog.tsx` (638), `cosmic/at-mention.tsx`, `cosmic/clarify-card.tsx`, `cosmic/typewriter.tsx`, `cosmic/home-background.tsx`, `cosmic/adsense-banner.tsx`, `cosmic/agent-activity.tsx`, `dashboard/WarpStudioExpansion.tsx`, `dashboard/InvitesPanel.tsx`, `dashboard/count-up.tsx`, `home/LiveWhiteboard.tsx`, `rewards/BadgeUnlockWatcher.tsx`, `rewards/BroadcastPopup.tsx`, `rewards/WhatsNewBell.tsx`, `ui/aether-hero.tsx` (370), `ui/prisma-hero.tsx`. ≈4,000 lines of shipped-but-unreachable UI, including the badge/notification system and the connector dialog that `DOCS.md §19` documents as live.

**F-13 · `sitemap.xml` and `robots.txt` contradict each other.** The sitemap lists `https://blackwhole.online/agent` at priority 0.8; `robots.txt` has `Disallow: /agent/`. `/agent` is also behind auth + `ProGate`, so it can never render for a crawler. Meanwhile `/people`, `/showcase` and `/p/$slug` are crawlable-but-omitted from the sitemap.

**F-14 · `DOCS.md` is ~2 months stale and wrong on load-bearing details.** It claims Next.js-adjacent Tailwind **v3** (repo is v4), Framer Motion **v11** (v12 + `motion` v13), `favicon.svg` (repo ships `favicon.png`), "Gemini 2.5 Pro / GPT-4o" (repo runs `gemini-3.6-flash` / `gpt-5.4` / `gpt-6-astra`), Pro = **$9 with 100 credits/mo** and no Premium tier (repo has 3 tiers + metered Ultra), port **5000** (vite config defaults to 3000), `/owner` route (actual route is `/secure-admin-access` + `AdminConsole`), and it never mentions 188 server functions, MCP, E2B, WebAuthn, checkpoints, GitHub sync or Vercel publish. It ends "last updated 28 July 2026".

**F-15 · Repo hygiene.** `attached_assets/` holds **3 byte-identical** copies of the same 9 KB pasted spec plus a 330 KB phone screenshot; `screenshots/` holds 4 more images; `bun.lock` (400 KB) *and* `package-lock.json` (592 KB) are both committed while `package.json` and `DOCS.md §23` mandate npm; `googlea388ad772def5e9b.html` is a stray Search-Console verification file; `.replit`, `replit.md`, `.replit_integration_files/` and `server/replit_integrations/` (audio/chat/image/batch) are Replit-platform leftovers that the Vercel deploy never uses.

**F-19 · 103 server functions use an API the framework now rejects — and `DOCS.md` mandates it.**
Every SSR pass floods the log with `createServerFn().inputValidator() is deprecated. Use createServerFn().validator() instead.` across **103 call sites in 27 files** (0 uses of `.validator()`). `@tanstack/react-start` is at `1.168.35`, where `.inputValidator()` is deprecated. But `DOCS.md §23` states *"All server functions must use `.inputValidator()` (not `.validator()`)"* and §24 tells contributors to grep for `.validator(` and change every match back — i.e. the documented convention is now exactly backwards, and following it actively creates deprecation debt. It will break on the next major bump.

### 🟢 LOW

**F-16 · Lint is 4,125 errors deep.** 4,092 are `prettier/prettier` (the repo has a `.prettierrc` and a `format` script but was never run against it) — auto-fixable in one pass. The remaining 78 are real: 24 `@typescript-eslint/no-explicit-any`, 4 `no-empty` (silent `catch {}` in `warp-master.functions.ts:348,354,772` and `cosmic-agent.server.ts:181`), 3 `react-hooks/rules-of-hooks` (`admin-session.server.ts:35,40,46` — a server-side `useSession` collides with the hook lint rule), 3 `exhaustive-deps`, 2 `prefer-const`, 40 `react-refresh/only-export-components`, 2 stale `eslint-disable` directives.

**F-17 · Duplicate/competing auth UI.** Three sign-in implementations coexist: `/auth` (`AuthForm` + `AuthShowcase`), the homepage `AuthModal`, and `AccountGate`. They use different palettes and different redirect targets.

**F-18 · Naming leakage in user-facing copy.** `/terms` caps-locks "**WARP'S** TOTAL LIABILITY" inside a Black Hole terms page; `twitter:site` is `@warpai`; the consent storage key is `warp_cookie_consent`; `MadeWithCosmic` says "Made with Black Hole" in its docblock but "Cosmic" in its name and redirects to `/`.

---

## 5. What is genuinely good (do not break)

1. **Honesty discipline.** A repeated, enforced principle across `AGENTS.md`, `.agents/memory/*` and the code: no simulated progress, no fake file writes, real errors surfaced verbatim. `activity.ts`, `ThinkingSequence.tsx`, `agent-status.tsx` and `build-chat.ts` all carry comments stating it, and the implementation matches.
2. **Real verification.** Asset/link checking, `run_checks`, `diagnose`, checkpoints/restore, and a 3-round check-and-repair loop.
3. **Security engineering depth.** RLS on all 19 tables, AES-256-GCM key vault with 4-char hints only, service-role client gated behind dynamic `import()` inside handlers, breach-checked passwords, WebAuthn + TOTP, owner-only `warp-master` with an `AUTH_PROTECTED_FILES` boundary and shell-command denylist, admin device approval, audit logs.
4. **Type safety.** `tsc --noEmit` is clean across ~50k lines with `noExplicitAny` mostly enforced.
5. **BYOK as a business model.** Connecting a key performs a real provider call and returns the account's actual model list — no hardcoded catalogue.
6. **Documentation prose quality.** The 10 `/docs` pages are well-written, specific and honest ("A note on honesty", "What the agent will not do"). The problem is that some of it is factually out of date, not that it's badly written.

---

## 6. Suggested change programme (prioritised)

| # | Change | Fixes | Effort |
|---|---|---|---|
| 1 | **Sandbox hardening** — drop `allow-same-origin` on `/p/$slug` + `/showcase`, add `referrerPolicy`, serve published sites isolated | F-02 | S |
| 2 | **Real security headers** via Nitro `routeRules` (works on Vercel), CSP for all paths | F-05 | S |
| 3 | **Commit the lockfile registry fix** + delete `bun.lock` | F-01, F-15 | XS |
| 4 | **Rebuild the homepage** — Singularity Horizon hero, real prompt composer, product-accurate copy, SSR-visible, proper `head()`/canonical/OG, delete the duplicate `AuthModal` | F-03, F-04, F-17 | L |
| 5 | **One design system** — kill the Cormorant phantom, pick one palette + token set, apply `.workspace-root` (or a shared shell) to all 38 routes | F-09, F-10, F-11 | L |
| 6 | **Single source of truth for credits/plans** — derive `/docs/credits`, `DOCS.md`, `README.md` and `/pricing` from `plans.ts` + `user.functions.ts` | F-07 | M |
| 7 | **Premium ≥ Pro** for the Made-with badge and every other gate | F-08 | XS |
| 8 | **Fix Supabase project resolution** — one project ID, fail loudly instead of falling back to a stale one | F-06 | S |
| 9 | **Delete or rewire the 20 dead components** (~4k lines) | F-12 | M |
| 10 | **SEO consistency** — sitemap ↔ robots ↔ canonical ↔ JSON-LD | F-13 | S |
| 11 | **Rewrite `DOCS.md`** to match the code as it is today | F-14 | M |
| 12 | **`eslint --fix` + resolve the 78 real lint errors**, add a CI gate | F-16 | M |
| 13 | **Purge brand ghosts** — Warp/Cosmic strings in legal copy, meta, storage keys | F-18 | S |
| 14 | **Repo hygiene** — drop duplicate assets, Replit leftovers, stray verification file | F-15 | XS |

---

## 7. Changes already applied

Nine findings plus one dead flow fixed in this pass. Each was verified after the change, not assumed.

| Finding | Change | Verification |
|---|---|---|
| **F-01** lockfile on a dead registry | Rewrote 186 `resolved` URLs from `package-firewall.replit.{internal,local}` → `registry.npmjs.org` (integrity hashes untouched) | `npm ci` → 953 packages, 42 bins, 24 s |
| **F-02** same-origin iframe XSS | `p.$slug.tsx`: sandbox is now `allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox` (no `allow-same-origin` → opaque origin) + `referrerPolicy="no-referrer"`, extracted to a documented `PUBLISHED_SITE_SANDBOX` constant. `showcase.tsx`: thumbnails are now fully inert (`sandbox=""`, `loading="lazy"`) | `grep sandbox=` → zero `allow-same-origin` anywhere in `src` |
| **F-05** security headers inert | New `.vite-plugins/security-headers.ts` = single source of truth; wired into Nitro `routeRules` (production, all presets) + a dev-server plugin (local parity); `public/_headers` corrected (CSP was scoped to `/` only) and kept as the Cloudflare/Netlify fallback | Production: Nitro compiled the rules into **edge-level** `routes[].headers` in `.vercel/output/config.json`, with `/p/(.*)` matched ahead of `/(.*)`. Dev: `curl -I /` returns all 7 headers |
| **F-06** wrong Supabase project | `vite.config.ts` now reads the project id from `supabase/config.toml` (where all 25 migrations are applied) instead of hardcoding a retired project; warns when env vars are missing and **errors** when env and `config.toml` disagree | Dev server now resolves `mwefmfjwdhwmvqpygftd` (was `eaeluuiwakbgtcdlytia`) and logs the fallback warning |
| **F-08** Premium saw the badge | `made-with-cosmic.tsx` uses an `AD_FREE_PLANS` set covering `pro` **and** `premium`; `p.$slug.tsx` now resolves the viewer's real plan via `useSubscription()` instead of hardcoding `plan="free"` | Source-verified; `tsc` clean |
| **F-13** sitemap ↔ robots conflict | Removed `/agent` (Disallowed in robots.txt **and** behind auth + `ProGate`, so never renderable by a crawler); added the crawlable, content-bearing `/people` | `/sitemap.xml` → 20 URLs, zero `/agent` |
| **F-09** phantom font | `:root --font-sans/--font-display` now name faces the repo actually ships (Plus Jakarta Sans / Syne, matching `.workspace-root`) instead of the never-loaded "Cormorant Garamond"; the one remaining serif reference is now an honest system-serif stack | 20 routes no longer fall back to Georgia |
| **F-03** homepage SSR'd only a spinner | Rewrote `src/routes/index.tsx`. The landing is now always server-rendered; the signed-in redirect to `/dashboard` moved into an effect instead of gating the whole render. Added the missing `head()` — title, description, OG/Twitter image, `og:url`, canonical | `/` now serves **42,309 bytes / 5,721 crawler-visible characters** (was 5,762 bytes containing a loader and nothing else) |
| **F-04** homepage marketed a whiteboard app | Full rebuild on the studio design tokens (`.workspace-root`, `studio-glass`, `studio-panel`) instead of 48 hardcoded green hex values. `SingularityHorizon` is now the hero background as `.lovable/plan/singularity-horizon-homepage-hero-2026-09-24.md` specified — it had been orphaned on `/dashboard`. Real prompt composer with Build-it submit and 4 suggestion chips. Copy rewritten from the actual pipeline in `docs.index.tsx`. The modes section renders **`WARP_MODELS` imported from `src/lib/ai-models.ts`**, so the homepage cannot drift from the real catalogue. Deleted the duplicate 130-line `AuthModal` + `GoogleIcon`; footer's nine `href="#"` dead links replaced with 16 real routes | All 22 internal links return 200, zero `href="#"`, all 4 in-page anchors resolve, no hydration errors |
| **bonus** dead pending-prompt flow | `warp_pending_prompt` was written by the homepage and read by **nothing**, so a visitor who typed a brief then signed in had to retype it. Extracted to `src/lib/pending-prompt.ts` (`savePendingPrompt` / `takePendingPrompt`, destructive read that only fills an empty composer) and wired `/dashboard` to consume it | Homepage → `/auth?redirect=/dashboard` → studio composer prefilled |

### Feature added: UTC day/night homepage with shooting stars

Requested directly: *"in the time of night UTC the vibe of the homepage change into the night fully, the shooting starts at the background of hero section and over roll homepage perfectly"*, plus animations placed at my discretion.

| Piece | File | What it does |
|---|---|---|
| Phase logic | `src/lib/home-phase.ts` | Night = 18:00–06:00 UTC, absolute (every visitor on earth sees the same mood at the same moment). Pure functions, so SSR and first client render agree and hydration stays clean. `msUntilNextFlip` / `nextFlipLabel` power the nav countdown. Stored manual choice via `readPhaseChoice`/`writePhaseChoice`. |
| Shooting stars | `src/components/cosmic/shooting-stars.tsx` | Fixed full-viewport canvas, so meteors sit behind the hero **and keep rolling across the whole page on scroll** — the night is the page's atmosphere, not a hero sticker. Twinkling starfield + meteors with gradient trails and bright heads. `prefers-reduced-motion` → one static frame, no loop. Pauses on `document.hidden`. DPR capped at 2. All work in effects, so SSR/hydration untouched. |
| Palettes | `src/styles.css` (`.home-day` / `.home-night`) | Two full token sets overriding `.workspace-root`, so one attribute flip re-tints every surface. Day = sunlit paper + forest (the daylight mood of the production design, but as real tokens). Night = the existing studio dark. Includes day overrides for the hardcoded-dark `studio-glass` / `studio-panel`. |
| Day sky | `.home-sky-day` | Pure-CSS daylight behind the hero: warm sun wash, soft haze, a 26 s drifting light. No image, no WebGL. |
| The roll | `.home-sweep` | When the clock flips (or the toggle is used) a horizon band sweeps top→bottom over the **entire page including the nav**, and the new palette is what's left under it. `z-index: 60`, `pointer-events: none`, unmounts on `animationend`, disabled under reduced motion. This is the "night rolls over the homepage" moment. |
| Animations (my picks) | `src/routes/index.tsx` | Hero word-by-word stagger with blur-out; shimmer across the accent line; scroll reveals (`whileInView`, once) on every section with staggered card delays; hover lift + icon glow on cards; focus glow on the composer; nav sun/moon glyph float. Revived two orphans: `CountUp` (stats) and the `animate-marquee-x` utility (provider strip) — both were dead code. |
| Previewability | `?mood=night` / `?mood=day` | Pins the mood for one visit and is read during SSR, so the pinned mood is what gets server-rendered. Without it the page follows the clock; the nav pill shows `Night · flips 06:00 UTC` and cycles auto → night → day → auto. |

**Verification:** phase math unit-checked at every boundary (00/05/06/12/17/18/23 UTC) · `?mood=night` SSRs `home-night` + the canvas + SingularityHorizon, `?mood=day` SSRs `home-day` + the CSS sky and no canvas · night page carries 6,041 crawler-visible characters · `tsc` clean · build exit 0 · edge headers intact · 0 lint problems on touched files · no hydration errors in the dev log.

### Feature added: the normal agent became a real coding agent

Requested directly: *"fully transform my agent… skilled, professional, does debugging, runs commands, installs anything the user wants… at Codex level or better."* Scoped by the user to the **normal agent only** (`/dashboard` + `/api/build-chat`) — the Superagent was deliberately left untouched.

Six concrete defects were found by reading the code, not by guessing:

| # | Defect found | Why it stopped the agent behaving like a real one |
|---|---|---|
| 1 | `run_checks`'s own tool description told the model **"This environment has NO shell, so shell commands cannot be executed"** — while `run_command` (a real E2B sandbox) sat in the *same* tool set | The agent was instructed by its own tooling that it could not run commands. It also accepted a `commands` array purely to report each entry as `notRunnable`. Self-sabotage: the model either refused or invented excuses. |
| 2 | `run_command` re-wrote **every** project file into the sandbox before **every** command | Anything the agent scaffolded or generated inside the machine was clobbered by the next command. |
| 3 | `run_command` **killed the warm sandbox when a command failed** | `node_modules` and the build cache were destroyed at the exact moment a debug loop needed them — the opposite of what a debugging agent requires. |
| 4 | **No install, test, dev-server, or write-file tools** | It could not install a package the user named, could not run a test suite, could not prove an app boots, and could only create files via a whole-site rebuild. |
| 5 | Verification was **parser-only** (`runProjectChecks`) | A type error, a missing module or a broken bundler config passed "checks". The repair loop was cosmetic, so it could not self-heal. |
| 6 | The UI **never showed command output** — no stdout, stderr or exit code anywhere in `BuildChat`/`RunTimeline`/`activity.ts` | A coding agent that hides its commands is indistinguishable from one that never ran them. (The one component that *did* render terminals, `AgentActivityCard`, belongs to the Superagent.) |

**What replaced them:**

| Piece | File | What it does |
|---|---|---|
| Persistent machine runtime | `src/lib/agent-sandbox.server.ts` (new) | ONE warm machine per project for the whole run *and across runs* — installs, caches, generated files and cwd all survive between tool calls, so `npm install` → `npm run build` genuinely works. Files sync **once per run**, never per command. A failing command is a *result*, not an exception, and never destroys the machine. Egress allowlisted to package registries; secrets redacted (OpenAI/Supabase/GitHub/JWT patterns); output capped head+tail because the real error lives at the end. |
| Real engineering tools | `src/routes/api/build-chat.ts` | **25 → 32 tools.** New: `install_packages` (detects npm/yarn/pnpm/pip from the real lockfile, then confirms from *disk* what actually landed), `run_tests` (real runner detection, real pass/fail counts), `run_dev_server` (background server + live public URL, reported only if it *actually answered*), `write_file`, `read_sandbox_file` (build output, lockfiles, generated config), `machine_status` (true warm/fresh state, real Node/Python versions, packages present), `reset_machine`. `run_command` gained `cwd` and now routes through one funnel. |
| Real compilation in the loop | `autoCheck` in `build-chat.ts` | When the project declares a `build`/`typecheck`/`check`/`lint` script, the **actual** script runs and its genuine compiler output is folded into the verdict and the repair budget. If `node_modules` is missing it says so and instructs the agent to install — it never silently passes. Plain HTML/CSS/JS projects have no `package.json`, so they pay nothing. |
| Engineering contract | system prompt in `build-chat.ts` | New `ENGINEERING LOOP`: install first → let the real build run → read the *actual* error → fix the cause → re-run until exit 0 → run tests → only then report. Plus: a non-zero exit is **information, not the end of the run**; install what the user names and confirm it landed rather than describing how they might install it. |
| Real terminal UI | `src/components/agent/AgentTerminal.tsx` + `src/lib/agent-terminal.ts` (both new) | Renders the genuine transcript streamed as `data-command` parts: the exact command, cwd, real stdout, real stderr in destructive colour, an exit-code badge, duration, a warm/fresh machine chip, and an in-flight "running" state so a long install is visible rather than silently missing. The most recent command auto-expands — that is the one whose error matters. Nothing is simulated or animated fake text. |
| Run transcript | `data-machine` stream part | After the stream ends, the real command log (every command, exit code, duration, output) is emitted for the UI — never a model's summary of what it thinks it did. |

**Verification:** 17/17 extractor tests (transcript assembly, in-flight state, refused commands not spinning forever, nullish safety) · 29/29 runtime-helper tests (secret redaction, head+tail truncation, `cwd` traversal containment — `../../etc/passwd` and `/etc/passwd` cannot escape the project root) · `tsc` clean · build exit 0 · 13/13 routes 200 · `POST /api/build-chat` returns **400 Missing projectId** then **401 Unauthorized** (guard order intact, module loads and executes — not a 500) · 0 lint errors on touched files · clean dev-server reloads.

**Not verifiable here:** live E2B execution — `E2B_API_KEY` is held in Lovable, not in this workspace. The runtime is written against the exact API pattern already proven in this repo (`Sandbox.list` → `connect` → `create` → `setTimeout` → `commands.run` → `files.*`), every SDK member that varies between versions is guarded at runtime, and the honest-failure paths are unit-tested. First deploy should be smoke-tested with "create a Vite + React app and add Tailwind" to confirm install → build → dev-server end to end.

**Also fixed on the way:** a pre-existing `react-hooks/exhaustive-deps` warning in `BuildChat` (the `?? []` fallback created a new array identity every render, invalidating downstream memos), and `build-chat.ts` is now prettier-clean (it was not before — use GitHub's `?w=1` to review the real changes without the whitespace churn).

### Feature added: the full Codex-style run experience

Requested directly: *"full codex vibe — first the thinking 'breathing effect' and user can pull down what AI is thinking, then fully step by step, frame by frame, everything telling the user… files added, terminal used, run commands, debugging, analyse code, fixing errors… and when everything is built up writing files make the preview Node.js, it handles all, don't need the user… and when all things done so in the last show full summary."*

Two further defects surfaced while reading for this:

| # | Defect found | Consequence |
|---|---|---|
| 7 | The model's **real reasoning was streamed and then thrown away**. `ai-gateway.server` already sets `forceReasoning: true`, `reasoningSummary: "auto"` and a reasoning-effort ladder, and `BuildChat:80` kept `reasoning` parts in the message — but **not one character was ever rendered**. `ThinkingLine` breathed and showed a phase note only. | The user watched a spinner while the agent reasoned in private. The single biggest "it doesn't feel like a real agent" gap. |
| 8 | The preview was the merged `preview_html` — **one document assembled from every file** | A real multi-page project lost its sibling pages, relative links and separate CSS/JS in the preview, so what the user saw was not what was written. |

**What now renders, in order, as six frames:**

| Frame | Component | Content |
|---|---|---|
| 1 · Understanding | `IntentFrame` | What the agent classified the request as, with the real confidence — before any tool runs. |
| 2 · Thinking | `ThinkingStream` | The model's **actual reasoning**, breathing glow while it streams, live text with a caret, auto-scrolling. **Pull-down** to read every word; auto-collapses to "Thought for N.Ns" when it commits to acting. If the user takes control of the collapse state, that choice is never overridden. Renders **nothing** when there is no reasoning — it never fabricates plausible-looking thoughts. |
| 3 · Working | `AgentRun` (existing) | Every step, phase, file, check and fix in order. |
| 4 · Terminal | `AgentTerminal` | Real commands, cwd, stdout, stderr, exit codes, durations, warm/fresh machine chip, in-flight state. |
| 5 · Preview | `PreviewCard` | The live URL the agent's own Node server answered, with an Open button. |
| 6 · Summary | `RunSummaryCard` | The full end-of-run report (below). |

**The automatic Node.js preview** (`src/lib/agent-preview.server.ts`): the first write starts a real, **dependency-free** Node HTTP server on the project's machine serving the actual file tree — so sibling pages, relative links, nested CSS/JS and correct MIME types all genuinely work. It must boot before anything is installed, so it has no dependencies at all. Started once per run; later writes just push files to the machine and the server picks them up live because it reads from disk per request, so the preview updates as the agent works with no restart. When the project has a real `dev`/`start`/`serve` script *and* `node_modules` present, it runs the framework's own dev server instead. It is **never reported as live until it actually answered** (polled up to 14s); if it cannot be proven, the card says so plainly and the static preview keeps working. Path traversal is contained to the project root, and a directory with no `index.html` lists truthfully instead of going blank.

**The full summary** (`data-summary`, emitted at end of run): classified intent, real duration, the final task list with statuses, per-file diffs with +/−, line and byte totals, commands run vs succeeded vs failed **with the real stderr of every failure**, the last verification verdict, repair rounds used, preview state, and the machine id. Deliberately strict verdict — an unproven preview, a failed command, a task left `pending`/`running`, or a run that wrote nothing is reported as **"Completed with issues"** with the reasons listed. A model is never asked to summarise its own run, because that is how agents end up claiming work they did not do.

**Verification:** **21/21** tests against the *actually running* injected preview server (spawned with real Node and fetched over HTTP): index served, **sibling page reachable so relative links survive**, nested CSS with correct MIME, real 404s, raw *and* URL-encoded traversal blocked with nothing leaked, directory listing, and **live update without restart** · **32/32** summary/reasoning/preview extractor tests (including "a run that did nothing says so" and "unknown checks are not claimed as passed") · **18/18** combined regression suite · 17/17 terminal · 29/29 sandbox helpers · `tsc` clean · build exit 0 · 14/14 routes 200 · `/api/build-chat` still 400 → 401 · 0 lint errors and 0 warnings on touched files.

**Environment note:** `node_modules` was found empty mid-task (the sandbox resets it); `npm ci` restored 953 packages in 21s with no lockfile rewriting, which independently confirms the F-01 registry fix works from a clean checkout.

### Verification run after all changes
- `tsc --noEmit` → **0 errors**
- `npm run build` → **exit 0**, `.vercel/output` emitted, edge config correct (`/p/(.*)` loose CSP matched ahead of `/(.*)` strict CSP)
- 20/20 public routes → expected status (19 × 200, `/p/nonexistent` × 404)
- CSP present on both `/` (strict) and `/p/*` (published-site) in dev **and** in the production edge config
- ESLint on every file touched → **0 problems** (formatted to the repo's own `.prettierrc`)
- `/` link audit → 22 internal targets all 200, zero `href="#"`, all in-page anchors resolve
- Dev server log after the homepage rewrite → no hydration or SSR errors

### A design decision worth recording
I initially added a root `vercel.json` for headers and then **removed it**. Vercel merges `vercel.json` headers with Build Output API headers, and two `Content-Security-Policy` headers are enforced as an *intersection* — which would have silently applied the strict app policy to `/p/*` and broken every published user site's external images and fonts. Nitro's `routeRules` already produce correct edge-level, path-specific headers, so one mechanism is both sufficient and safer. `vercel.json` should not be reintroduced for headers.

### Still open (10 findings, untouched)
**F-07** credits contradict in 5 places · **F-10** five competing palettes (the homepage no longer contributes green, but orange/cyan/indigo/purple remain) · **F-11** inconsistent theme coverage · **F-12** 19 dead components (~3.7k lines — `count-up.tsx` and the `animate-marquee-x` utility were revived by the homepage rebuild, and `SingularityHorizon` is now used on two routes so it is no longer orphaned; `.hero-message--*` CSS is still dead) · **F-14** stale `DOCS.md` · **F-15** repo hygiene · **F-16** 4,125 lint errors repo-wide · **F-17** two duplicate auth UIs remaining (`/auth` + `AccountGate`; the homepage `AuthModal` is gone) · **F-18** Warp/Cosmic naming leakage · **F-19** 103 deprecated `.inputValidator()` call sites.

### Local state
- Dev server running on `0.0.0.0:3000` (live preview).
- `node_modules/` and `.vercel/` are gitignored build artifacts.
- Changes are on branch `arena/01a0f1fc-warpai-2caaa8fd`.
