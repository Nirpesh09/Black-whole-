# Warp — Complete Project Documentation

> **AI-powered website builder.** Describe an idea → Warp plans, designs, codes, and publishes a production-ready website in seconds.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture](#2-architecture)
3. [Tech Stack](#3-tech-stack)
4. [Directory Structure](#4-directory-structure)
5. [Environment Variables & Secrets](#5-environment-variables--secrets)
6. [Running Locally](#6-running-locally)
7. [Authentication](#7-authentication)
8. [Credit System](#8-credit-system)
9. [AI Pipeline](#9-ai-pipeline)
10. [Google AdSense Integration](#10-google-adsense-integration)
11. [Cookie Consent (GDPR / CCPA)](#11-cookie-consent-gdpr--ccpa)
12. [SEO & Structured Data](#12-seo--structured-data)
13. [PWA Support](#13-pwa-support)
14. [Security Headers](#14-security-headers)
15. [Database Schema (Supabase)](#15-database-schema-supabase)
16. [Payments (Stripe)](#16-payments-stripe)
17. [Deployment](#17-deployment)
18. [Key Routes](#18-key-routes)
19. [Component Library](#19-component-library)
20. [Analytics (PostHog)](#20-analytics-posthog)
21. [Agent / Warp Master](#21-agent--warp-master)
22. [Legal Pages](#22-legal-pages)
23. [Contributing & Code Style](#23-contributing--code-style)
24. [Troubleshooting](#24-troubleshooting)

---

## 1. Project Overview

Warp is a **full-stack AI website builder** targeting non-technical users. The core loop is:

```
User types a prompt
  → Warp Agent calls an LLM (Gemini / OpenAI)
  → LLM produces a complete HTML/CSS/JS website
  → Warp stores the project, renders a live preview
  → User can publish with one click to a public URL
```

The product has two surfaces:
| Surface | Description |
|---|---|
| **Public homepage** (`/`) | Marketing page + unauthenticated prompt entry |
| **Authenticated home** (`/` when logged in) | Full builder dashboard with sidebar, recent projects, and prompt box |

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────────┐
│                      Browser                            │
│  TanStack Start (React 19, SSR, file-based routing)     │
└───────────────────┬─────────────────────────────────────┘
                    │ SSR + RSC via Nitro/Vercel
┌───────────────────▼─────────────────────────────────────┐
│                  Server Functions                        │
│  (src/lib/*.functions.ts — .inputValidator() + .handler) │
└──────┬────────────────────────────┬──────────────────────┘
       │                            │
┌──────▼──────┐            ┌────────▼──────────┐
│  Supabase   │            │  AI Providers      │
│  (Postgres  │            │  Google Gemini     │
│  + Auth     │            │  OpenAI GPT-4o     │
│  + RLS)     │            │  (key via secret)  │
└─────────────┘            └───────────────────┘
```

### Request flow for website generation:
1. User submits prompt via `AuthenticatedHome` → calls `createProject` server fn
2. Server creates a Supabase `projects` row (status: `building`)
3. Background job calls Gemini/OpenAI with a structured prompt
4. LLM returns HTML + CSS + JS; stored in `project_builds`
5. Status updated to `done`; client polls and redirects to `/workspace/$projectId`

---

## 3. Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | TanStack Start v1 (React 19, SSR, file-based routing) |
| **Bundler** | Vite 8 + `@lovable.dev/vite-tanstack-config` |
| **Styling** | Tailwind CSS v3 + inline style objects (brand palette) |
| **Animation** | Framer Motion v11 |
| **State / Data** | TanStack Query v5 |
| **Auth** | Supabase Auth (email + Google OAuth) |
| **Database** | Supabase Postgres with RLS |
| **Payments** | Stripe Checkout + Webhooks |
| **AI** | Google Gemini 2.5 Pro / OpenAI GPT-4o |
| **Hosting** | Vercel (Nitro preset) + Cloudflare CDN |
| **Analytics** | PostHog (consent-gated) |
| **Advertising** | Google AdSense (consent-gated) |
| **Package manager** | npm (lockfile: `package-lock.json`) |

---

## 4. Directory Structure

```
warp/
├── public/
│   ├── ads.txt              ← AdSense publisher verification (REQUIRED)
│   ├── _headers             ← Security + CSP headers (Vercel/Cloudflare)
│   ├── favicon.svg
│   ├── manifest.json        ← PWA manifest
│   ├── robots.txt
│   └── llms.txt             ← LLM crawler hints
│
├── src/
│   ├── components/
│   │   ├── ads/
│   │   │   ├── AdUnit.tsx       ← Reusable AdSense slot component
│   │   │   └── CookieBanner.tsx ← GDPR cookie consent UI
│   │   ├── agent/           ← Warp Master agent UI
│   │   ├── auth/
│   │   │   ├── AuthForm.tsx     ← White-theme sign-in/sign-up form
│   │   │   └── AuthShowcase.tsx ← Black animated left panel
│   │   ├── cosmic/          ← Shared UI (nav, sidebar, user-menu)
│   │   └── ui/              ← shadcn/ui component library
│   │
│   ├── hooks/               ← useMe, useSubscription, useCheckout, …
│   ├── integrations/
│   │   ├── lovable/         ← Lovable platform bridge
│   │   └── supabase/        ← Supabase client + generated types
│   ├── lib/
│   │   └── *.functions.ts   ← TanStack Start server functions
│   │
│   ├── routes/
│   │   ├── __root.tsx       ← HTML shell, global head, cookie banner
│   │   ├── index.tsx        ← Public homepage + AuthenticatedHome
│   │   ├── auth.tsx         ← Sign-in / sign-up page
│   │   ├── pricing.tsx
│   │   ├── showcase.tsx
│   │   ├── privacy.tsx      ← Privacy Policy
│   │   ├── terms.tsx        ← Terms of Service
│   │   ├── p.$slug.tsx      ← Public project preview
│   │   └── _authenticated/  ← Protected routes (workspace, settings, agent)
│   │
│   ├── styles.css           ← Global CSS + Tailwind directives
│   └── routeTree.gen.ts     ← Auto-generated by TanStack Router (do not edit)
│
├── DOCS.md                  ← This file
├── package.json
├── package-lock.json        ← Committed lockfile — run `npm ci` for reproducible installs
├── tsconfig.json
└── vite.config.ts
```

---

## 5. Environment Variables & Secrets

All secrets are managed via **Replit Secrets** (never in `.env` files in version control).

| Variable | Where to set | Purpose |
|---|---|---|
| `SESSION_SECRET` | Replit Secret | Server-side session signing |
| `GEMINI_API_KEY` | Replit Secret | Google Gemini AI generation |
| `OPENAI_API_KEY` | Replit Secret | OpenAI fallback generation |
| `VITE_SUPABASE_URL` | Replit env | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Replit env | Supabase anonymous key |
| `STRIPE_SECRET_KEY` | Replit Secret | Stripe server-side payments |
| `STRIPE_WEBHOOK_SECRET` | Replit Secret | Stripe webhook signature verification |
| `VITE_POSTHOG_KEY` | Replit env (optional) | PostHog analytics — leave blank to disable |

> **AdSense does not require a secret.** The publisher ID (`ca-pub-3649936420461243`) is public and embedded in `__root.tsx`.

---

## 6. Running Locally

```bash
# Install dependencies (uses lockfile for reproducible installs)
npm ci

# Start dev server (hot-reload on port 5000)
npm run dev

# Type-check
npx tsc --noEmit

# Production build
npm run build
```

The dev server runs at `http://localhost:5000`. In Replit, the preview pane connects via the public `$REPLIT_DEV_DOMAIN` proxy.

> **Why `npm ci` instead of `npm install`?**
> `npm ci` uses the committed `package-lock.json` to install exactly the same versions every time — no version drift, faster CI. The lockfile **is committed to this repo** (not `.gitignore`d) specifically for this purpose.

---

## 7. Authentication

Powered by **Supabase Auth**.

### Flows supported
| Flow | Implementation |
|---|---|
| Email + password | `supabase.auth.signInWithPassword` / `signUp` |
| Google OAuth | `lovable.auth.signInWithOAuth("google", …)` |
| Magic link (email) | Available via Supabase, not currently in UI |
| Password reset | `/forgot-password` route |

### Session lifecycle
- Session is stored in Supabase's `localStorage` key.
- `_authenticated/route.tsx` throws a `redirect` to `/auth` if no session.
- On **sign-out**: user is redirected to `/` (public homepage) — never back to `/auth`.
- Google OAuth callback is handled at `/.lovable.oauth.consent`.

### Auth page design
- **Left panel (`AuthShowcase`)**: Pure black (`#080808`) with orange + white particle field, pulsing warp rings, cycling testimonials, and a counting stat.
- **Right panel (`AuthForm`)**: White background with soft orange glow orbs, light-themed inputs, orange CTA button.

---

## 8. Credit System

| Plan | Monthly credits | Generation cost |
|---|---|---|
| Free | 10 | ~1 per generation |
| Pro ($9/mo) | 100 | ~1 per generation |
| Extra packs | Purchasable | — |

- Credits are stored in the `credits` table in Supabase.
- Each successful generation decrements the balance via a server function.
- Balance is shown in `UserMenu` (top-right of authenticated home) and the sidebar footer.
- If balance reaches 0, the submit button is disabled and a prompt to upgrade appears.

---

## 9. AI Pipeline

### Providers & fallback
```
Primary: Google Gemini 2.5 Pro (GEMINI_API_KEY)
  ↓ on error / timeout
Fallback: OpenAI GPT-4o (OPENAI_API_KEY)
  ↓ on error
Error state shown to user
```

### Prompt engineering
Server functions in `src/lib/` construct a structured system prompt that:
1. Instructs the model to output a **single self-contained HTML file** (inline CSS + JS).
2. Provides brand/style guidance extracted from the user's prompt via a classify step.
3. Adds constraints (no external CDN links, no `<script type="module">`, max file size).

### Clarification mode
Before building, Warp can ask the user 1-3 clarifying questions (rendered as `ClarifyPanel` in the home UI). Questions are generated by a lightweight LLM call and cached for the session.

---

## 10. Google AdSense Integration

**Publisher ID:** `ca-pub-3649936420461243`

### How it works

The AdSense loader is **server-rendered in the document head** (plus the `google-adsense-account` verification meta tag). Google's crawler only reads the served HTML, so a post-hydration injection made the site look like it had no AdSense code at all. Ad **requests** stay consent-gated: Consent Mode v2 defaults every signal to denied and the `<ins>` slots only render after the CookieBanner is accepted.

```
User visits → CookieBanner shown
  ├─ "Accept all" → consent = "all" → AdSense script injected into <head>
  │                                  → Ad slots render (AdUnit components)
  └─ "Essential only" → consent = "essential" → AdSense never loads
                                               → Ad slots render nothing
```

### Files involved

| File | Role |
|---|---|
| `public/ads.txt` | **Required.** Authorises Google to serve ads on this domain. Must be at `https://yourdomain.com/ads.txt`. |
| `src/components/ads/CookieBanner.tsx` | Consent UI. Exports `hasAdConsent()` and `setConsentLevel()`. |
| `src/components/ads/AdUnit.tsx` | Reusable `<ins class="adsbygoogle">` wrapper. |
| `src/routes/__root.tsx` | Renders the AdSense `<script>` and `google-adsense-account` meta in the SSR head; ad slots gate on consent. |

### Using AdUnit in a page

```tsx
import { AdUnit, AdBanner, AdRectangle, AdInArticle } from "@/components/ads/AdUnit";

// Auto-responsive (best for most placements)
<AdBanner slot="YOUR_SLOT_ID" />

// 300×250 medium rectangle (sidebar / footer)
<AdRectangle slot="YOUR_SLOT_ID" />

// In-article native ad (between content paragraphs)
<AdInArticle slot="YOUR_SLOT_ID" />

// Custom
<AdUnit slot="YOUR_SLOT_ID" format="fluid" className="my-4" />
```

### Getting ad slot IDs
1. Log in to [Google AdSense](https://adsense.google.com/).
2. Go to **Ads → By ad unit → Create ad unit**.
3. Copy the numeric slot ID (e.g. `1234567890`).
4. Replace `"YOUR_SLOT_ID"` in the component usage above.

### ads.txt verification
AdSense **requires** `ads.txt` at `https://yourdomain.com/ads.txt`. The file is already present at `public/ads.txt` with the correct content:
```
google.com, pub-3649936420461243, DIRECT, f08c47fec0942fa0
```
After deployment, verify at: `https://adstxt.guru/lookup/yourdomain.com`

### AdSense approval checklist
- [x] `ads.txt` present at root  
- [x] Privacy Policy page with cookie disclosure (`/privacy`)  
- [x] Cookie consent banner (GDPR-compliant)  
- [x] AdSense script only loads with consent  
- [ ] Domain must have sufficient unique content (Google requires 6+ months of content for approval on new domains)  
- [ ] Site must be publicly accessible (no login wall on all pages)  

---

## 11. Cookie Consent (GDPR / CCPA)

### Consent levels

| Level | Stored value | AdSense | PostHog |
|---|---|---|---|
| Full consent | `"all"` | ✅ loads | ✅ loads |
| Essential only | `"essential"` | ❌ blocked | ❌ blocked |
| Dismissed (no choice) | `"dismissed"` | ❌ blocked | ❌ blocked |
| Not yet seen | `null` (no key) | ❌ blocked | ❌ blocked |

### Storage
Consent is stored in `localStorage` under the key `warp_cookie_consent`.

### Changing consent
Users can re-open the banner by calling `localStorage.removeItem("warp_cookie_consent")` and reloading — or you can add a "Cookie settings" link in the footer that calls:
```tsx
import { setConsentLevel } from "@/components/ads/CookieBanner";
// Reset so banner shows again on next visit:
localStorage.removeItem("warp_cookie_consent");
window.location.reload();
```

### Live consent changes
When the user clicks Accept in the same session, `CookieBanner` fires a `CustomEvent("warp:consent", { detail: { level } })` on `window`. `__root.tsx` listens for this and injects AdSense immediately — no page reload required.

---

## 12. SEO & Structured Data

### Per-page meta tags
Every route uses TanStack Router's `head()` function:
```tsx
export const Route = createFileRoute("/your-page")({
  head: () => ({
    meta: [
      { title: "Page Title — Warp" },
      { name: "description", content: "…" },
      { property: "og:title", content: "…" },
      { property: "og:image", content: "https://…/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://cosmicagent.lovable.app/your-page" }],
  }),
});
```

### Global JSON-LD (Schema.org)
Defined in `__root.tsx` → `head.scripts`. Includes:
- `WebSite` with `SearchAction` (sitelinks search box)
- `SoftwareApplication` with `AggregateRating` and `Offer` nodes
- `Organization` with `ContactPoint`

### Sitemap
Auto-generated at `/sitemap.xml` by `src/routes/sitemap[.]xml.ts`.

### robots.txt
Allows all public pages; blocks authenticated routes, API endpoints, and agent paths. Located at `public/robots.txt`.

---

## 13. PWA Support

`public/manifest.json` enables "Add to Home Screen" on mobile:

| Property | Value |
|---|---|
| `display` | `standalone` |
| `theme_color` | `#F2532A` (Warp orange) |
| `background_color` | `#ffffff` |
| `start_url` | `/` |
| Shortcuts | New Project, Showcase |

The manifest also includes a `screenshots` array for the Play Store / App Store PWA listing.

---

## 14. Security Headers

Configured in `public/_headers` (applied by Vercel/Cloudflare):

| Header | Value |
|---|---|
| `X-Frame-Options` | `SAMEORIGIN` |
| `X-Content-Type-Options` | `nosniff` |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `Content-Security-Policy` | Allows self + AdSense + PostHog; blocks everything else |

> **Note on CSP + AdSense:** AdSense requires `pagead2.googlesyndication.com`, `googleads.g.doubleclick.net`, and `tpc.googlesyndication.com` in the CSP `frame-src` and `script-src`. These are already included in `_headers`.

---

## 15. Database Schema (Supabase)

Key tables (all have Row Level Security enabled):

| Table | Purpose |
|---|---|
| `profiles` | User display name, avatar, plan, referral code |
| `credits` | Per-user credit balance + transaction log |
| `projects` | Website generation jobs (prompt, status, slug) |
| `project_builds` | Generated HTML/CSS/JS per project version |
| `subscriptions` | Stripe subscription state |
| `agent_configs` | Warp Master agent configuration per user |
| `agent_secrets` | Encrypted user-supplied API keys |

### Row-Level Security pattern
Every table has a policy like:
```sql
CREATE POLICY "Users can only access their own data"
  ON projects FOR ALL
  USING (auth.uid() = user_id);
```

---

## 16. Payments (Stripe)

### Products configured
| Product | Price | Billing |
|---|---|---|
| Warp Pro | $9/mo | Monthly recurring |
| Warp Pro Annual | $90/yr | Annual recurring |
| Credit Pack (100) | $5 | One-time |

### Integration points
- `src/hooks/useCheckout.ts` — creates a Stripe Checkout session via server fn
- `src/hooks/useSubscription.ts` — reads subscription state from Supabase
- `src/routes/success.tsx` — post-payment success page
- Webhook handler: updates `subscriptions` table on `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`

---

## 17. Deployment

### Platform: Vercel
The `vite.config.ts` uses `nitro.preset = "vercel"`. Deploy with:
```bash
# Via Replit "Publish" button — recommended
# Or manually:
vercel --prod
```

### Environment variables in production
Set these in the Vercel dashboard (or Replit deploy settings):
- `SESSION_SECRET`
- `GEMINI_API_KEY`
- `OPENAI_API_KEY`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `VITE_POSTHOG_KEY` (optional)

### Post-deploy checklist
- [ ] Verify `https://yourdomain.com/ads.txt` returns the AdSense line
- [ ] Verify `https://yourdomain.com/sitemap.xml` is accessible
- [ ] Submit sitemap to Google Search Console
- [ ] Verify structured data with [Rich Results Test](https://search.google.com/test/rich-results)
- [ ] Check CSP headers with [securityheaders.com](https://securityheaders.com)

---

## 18. Key Routes

| Path | Auth required | Description |
|---|---|---|
| `/` | No (switches view) | Public landing or authenticated builder dashboard |
| `/auth` | No | Sign-in / sign-up (white + black split layout) |
| `/forgot-password` | No | Password reset |
| `/pricing` | No | Plan comparison |
| `/showcase` | No | Public gallery of built sites |
| `/privacy` | No | Privacy Policy |
| `/terms` | No | Terms of Service |
| `/p/:slug` | No | Public published website preview |
| `/workspace/:projectId` | Yes | Project workspace / editor |
| `/settings` | Yes | Account, billing, API keys, appearance |
| `/usage` | Yes | Credit usage dashboard |
| `/agent` | Yes | Warp Master agentic interface |
| `/owner` | Yes (owner only) | Admin panel |

---

## 19. Component Library

Built on [shadcn/ui](https://ui.shadcn.com/) with custom Warp extensions:

### Ad components (`src/components/ads/`)
- `AdUnit` — base AdSense slot (consent-aware)
- `AdBanner` — full-width responsive banner
- `AdRectangle` — 300×250 medium rectangle
- `AdInArticle` — native in-article ad
- `CookieBanner` — GDPR cookie consent UI

### Auth components (`src/components/auth/`)
- `AuthForm` — light-theme sign-in/sign-up form with animated entrance
- `AuthShowcase` — dark animated left panel with particle field + testimonials

### Background components (`src/components/ui/`)
- `PrismaHero` / `HeroBackground` — video-based hero for public homepage
- `AetherHero` / `AetherBackground` — WebGL GLSL shader for authenticated dashboard

### Cosmic shared (`src/components/cosmic/`)
- `UserMenu` — profile dropdown (sign-out redirects to `/`)
- `CosmicBackground` — settings page background
- `PluginsDialog` — connector management

---

## 20. Analytics (PostHog)

PostHog is configured in `__root.tsx` and loads only when:
1. `VITE_POSTHOG_KEY` is set in the environment.
2. The user has granted analytics consent (`consent === "all"`).

**Currently the PostHog loader does not check consent** — if you have a `VITE_POSTHOG_KEY` set, add a consent check:
```tsx
// In __root.tsx PostHog useEffect:
if (!key || !hasAdConsent()) return;
```

Tracked events (add via `posthog.capture`):
- `project_created` — new website generation started
- `project_published` — website published publicly
- `subscription_started` — user upgraded to Pro
- `auth_signed_up` — new account created

---

## 21. Agent / Warp Master

Warp Master is an advanced agentic mode accessible at `/agent`. It provides:
- Multi-turn conversational website building
- File system access (read/write project files)
- Memory across sessions (stored in Supabase `agent_memory`)
- Plugin/connector system (OAuth connections to third-party services)
- Action log with reasoning trace

### Agent settings
Configurable per-user via `SettingsModal` → Agent tab:
- System prompt / personality
- Reasoning level (fast / balanced / thorough)
- Connected secrets (user-supplied OpenAI key, etc.)

---

## 22. Legal Pages

| Page | URL | Last updated |
|---|---|---|
| Privacy Policy | `/privacy` | 28 July 2026 |
| Terms of Service | `/terms` | 28 July 2026 |

Both pages use a consistent white design with orange icon headers, a comparison table for sub-processors (Privacy), and structured legal sections.

**Emails referenced:**
- `privacy@warpai.app` — data subject requests
- `legal@warpai.app` — legal enquiries
- `security@warpai.app` — vulnerability reports

---

## 23. Contributing & Code Style

### Conventions
- **File naming**: `kebab-case` for files, `PascalCase` for components
- **Styling**: Use Tailwind utility classes for layout; inline `style` objects for brand colours (avoids purging issues with dynamic classes)
- **Server functions**: All must use `.inputValidator()` (not `.validator()`). The Zod schema goes in `.inputValidator(z.object({…}))`.
- **Imports**: Use `@/` alias for `src/` — e.g. `import { supabase } from "@/integrations/supabase/client"`
- **No `any`**: Prefer explicit types. Use `unknown` + type narrowing where necessary.

### Brand colours (constant `C` in `index.tsx`)
```ts
const C = {
  orange:    "#F2532A",
  orangeHov: "#d94020",
  dark:      "#0a0a0a",
  text:      "#1C1917",
  muted:     "#78716C",
  border:    "#E5E3DE",
  bgAlt:     "#F7F7F5",
  white:     "#FFFFFF",
};
```

### Adding a new route
1. Create `src/routes/your-page.tsx` with `createFileRoute("/your-page")`.
2. Add a `head()` function with `title`, `description`, `og:*`, and `canonical`.
3. The route tree is **auto-generated** — do not edit `src/routeTree.gen.ts`.

### Adding a new server function
```ts
// src/lib/my-feature.functions.ts
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const myFn = createServerFn()
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    // server-only code here
    return { result: "ok" };
  });
```

---

## 24. Troubleshooting

### `vite: not found` on first run
```bash
npm ci   # uses lockfile — installs all deps including vite
```

### AdSense not showing ads
1. Check `public/ads.txt` is accessible at your domain root.
2. Ensure the user has granted consent (check `localStorage.getItem("warp_cookie_consent")`).
3. AdSense doesn't serve ads on `localhost` — use the dev placeholder (`showDevPlaceholder` prop).
4. New AdSense accounts require Google review (1-14 days).

### Sign-out doesn't redirect correctly
Sign-out from `UserMenu` (dropdown) and from `SettingsModal` → Session tab both navigate to `/` (public homepage). If you see a redirect to `/auth`, check that neither `user-menu.tsx` nor `SettingsModal.tsx` has a hard-coded `/auth` redirect.

### `routeTree.gen.ts` conflicts on merge
Delete the file and restart the dev server — it will be regenerated automatically:
```bash
rm src/routeTree.gen.ts && npm run dev
```

### TypeScript errors in server functions
All server functions must use `.inputValidator()` not `.validator()`. Run:
```bash
grep -r "\.validator(" src/lib/
```
Any matches should be changed to `.inputValidator(`.

### Cookie consent banner not appearing
The banner only shows if `localStorage.getItem("warp_cookie_consent")` returns `null`. To reset:
```js
localStorage.removeItem("warp_cookie_consent");
location.reload();
```

---

*Generated by Warp Agent — last updated 28 July 2026.*

## 25. Building and testing with the three agents

**Studio** and **Game Builder** can save batches of files with `apply_patch`. Use Build for edits and Plan for a proposal. For example, ask Studio to change the mobile menu, preserve desktop behavior and run the relevant checks. A file read or a proposed edit does not count as a saved change. One follow-up can wait in the open tab while the server finishes a build. Keep that tab open until the follow-up is accepted.

New games start with a 3D brief. The entry page links to `styles.css` and a module called `game.js`. Import Three.js as `three` using the bundled engine at `/vendor/three/three.module.js`. The game preview and public player prepare the two vendor modules inside an isolated frame. They need no external CDN. Existing single-file game documents still work.

**Memory** belongs to the signed-in user. Say “Remember that I prefer keyboard controls” in Game Builder to save a game preference. Studio and Game Builder use separate tags on approved profile rows. Older untagged preferences stay in Studio. Superagent uses its own agent memories and thread summaries. Avoid saving secrets as preferences.

**Superagent** can save multiple public site files together with `site_write_files`. Ask it to test the saved site by project ID, or to stage several temporary files for a command. Terminal output includes exit status. The scratch machine is discarded after that command. Keep private server source out of published static sites.

### Languages and machines

Studio and Game Builder use `setup_toolchain`. Superagent accepts a `language` option on `run_command`. The TypeScript compiler, HTML validator and Lua CLI install under `.bw-tools/<language>/node_modules/.bin`. Python, Node.js, Ruby, Go, Rust, Java and C++ checks report what the machine already has. Availability depends on the sandbox image, allowed registries and timeouts. Python packages can be installed with `python3 -m pip` and JavaScript packages with npm. Compile TypeScript before publishing. Static hosting does not run a Python service.

### Game Studio and multi-page projects

**Build game** starts a project from the brief. **Plan first** is optional. Game Studio checks for a saved run before starting one. Chat stays mounted across Play and Files. Inspect the latest saved source in Files. Restart reloads the player. If the game throws an exception, Play and Chat display its message. A loaded player alone does not establish that the game works.

For a static website, name the pages and any nested paths you need. For example, “Build three pages with index.html, pages/docs/start.html and pages/docs/api/auth.html.” The agent checks requested pages and internal links and can retry omissions. Use **Project page** above the signed preview to inspect an individual file. Download exports multi-file projects as a ZIP with folders intact.

### Computer and human checks

Open **Computer → Take control**. The panel joins a running browser or starts a session. A saved screenshot by itself has no interactive state. For HyperBrowser click inside the stream. With E2B click the current viewport, use the remote keyboard and send text or special keys. Frames refresh periodically while visible. Perform human checks yourself. Select **Release to agent** and tell the agent to continue. **End session** stops the computer. Closing the panel leaves it available until the provider expires it.

E2B control requires private sandbox traffic and a current browser session. Sessions created before this change cannot accept manual input. End the old session or allow it to expire and open the page again. Manual frames are sent to the authenticated viewer and stay out of tool history. On release the agent can read the page again. End the session before leaving a sensitive account unattended.

### Operator rollout

- Keep provider keys in Lovable server secrets. Project machines use `E2B_API_KEY` or the configured Daytona fallback. Superagent command execution requires `E2B_API_KEY`. The interactive browser requires an eligible account and `HYPERBROWSER_API_KEY` or `E2B_API_KEY` with private network support. The application frame policy permits the HyperBrowser Live View path.
- Verify the Supabase URL and service key point to the intended project before running authenticated checks. Game access uses active Pro, Premium or Ultra subscriptions, unexpired legacy paid grants and the platform owner RPC. A billing lookup error presents a retry.
- For multiple server workers, apply `supabase/manual/20261218_agent_computers.sql` to that project and set `BW_SHARED_COMPUTER=1` on every worker. The service-only table holds one session ID, manual-control flag and expiry per user. Without this flag, session coordination is local to a single process.
- To roll back shared control, end active sessions and unset the flag across workers. The unused table can remain. Roll back application changes with a new Git revert commit to preserve Lovable history.
