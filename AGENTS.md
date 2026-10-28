<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- The project workspace begins in chat-only mode and opens the split preview only after completed, passing agent checks; this prevents an empty preview or a partial edit from appearing as a finished build.
- The full activity view derives from streamed agent parts through the shared activity model; this keeps steps, commands, tasks, and diffs grounded in real execution rather than simulated progress.
- Normal workspace chat has a scoped semantic theme and a shared live-state working mark; presentation changes must not alter task execution or leak into the game studio.
- Welcome emails run during authenticated account bootstrap/read, derive recipients from verified auth records, use managed-send idempotency and server-only app metadata, and exclude accounts predating activation; this covers password and OAuth sign-ins without bulk sends or email tables.
- Account email templates share one React Email brand layout and an animated existing-logo asset with a readable first frame; this keeps branding consistent across email clients without scripts or CSS animation dependencies.
- The Agent area uses a dark cyan agentic-grid backdrop whose scan paths animate only when streamed agent state is active; this keeps visual status grounded in real execution and respects reduced motion.
- Site-gate signing and request helpers live in a server-only module behind thin server functions; this prevents crypto from entering the browser bundle.
- Homepage presentation uses a scoped semantic theme with unframed sections and the existing shared prompt control; this preserves submission behavior while isolating homepage colors from app themes.
- Website fonts are bundled locally and buttons use shared global finish tokens; this keeps typography reliable and rounds legacy controls without changing their behavior.
- Browser automation drivers load only inside browser actions with guarded failures; a driver initialization error must never prevent unrelated website pages from opening.
- The product splits across two hosts via src/lib/app-host.ts: blackwhole.online/www serve pre-signup marketing pages while app.blackwhole.online serves auth and the signed-in app; host checks must return false on previews so single-origin preview behavior never changes.

## Base44 sandbox setup (docker compose)

Everything below is what a fresh session needs to know to run this repo here; none of
it is restating the manifests.

- **Run it:** `docker compose -f docker-compose.base44.yml up -d` (repo root), then the
  preview is host port **3000**. One service (`web`) is enough — this is a single
  TanStack Start (Vite, SSR) app; the server functions run in the same process as the
  frontend (`src/server.ts`), there is no separate API process.
- **No local infrastructure.** Supabase (auth + data) and every AI provider are
  external services, so the stack has no database/cache services and no migrations to
  run. `drizzle/`, `server/db.ts` and `server/replit_integrations/` are dead Replit-era
  code — `DATABASE_URL` is never read by the running app.
- **Dependencies:** npm, from the committed `package-lock.json` (`npm ci`; ~25s). The
  compose command installs into the `node-modules` named volume on start and skips it
  while the lockfile hash is unchanged — do not install by hand, and do not "fix" the
  volume binding: it exists so the `./:/app` bind mount cannot shadow `node_modules`.
  `bun.lock`/`bunfig.toml` are Lovable leftovers; they are not used.
- **Supabase project pinning — do not "fix" it.** The committed `.env` points
  `SUPABASE_URL` at `eaeluuiwakbgtcdlytia`, which is a **paused** project;
  `src/integrations/supabase/client.ts` *and* `client.server.ts` deliberately rewrite
  that URL to the live project `jmzinowvcsffqcqycsuw`. Editing `.env` to the live URL
  changes nothing, and pointing it anywhere else breaks auth.
- **Service role key:** every privileged server path (`supabaseAdmin`, agent runs,
  watcher, credits, showcase author names, welcome emails) needs
  `SUPABASE_SERVICE_ROLE_KEY` (or `BW_SERVICE_ROLE_KEY`). The repo `.env` ships the
  literal string `placeholder`, so those paths fail with a Supabase auth error instead
  of a clear "not configured" message, and Supabase serves `401`s. The real key is
  delivered as a platform secret to `/run/base44/app.env` (last `env_file:` entry in
  compose, so a dashboard value always wins).
- **AI generation** needs an AI key: `GEMINI_API_KEY` is preferred
  (`GOOGLE_GENERATIVE_AI_API_KEY` also works), with `LOVABLE_API_KEY` as the fallback
  (`src/lib/agent-ai.server.ts`). Without one, the landing pages, auth and showcase
  work; building a site does not.
- **Preview host/origin:** `vite.config.ts` already sets `host: "0.0.0.0"`,
  `allowedHosts: true` and port 3000 (from `PORT`/`DEV_PORT`, else 3000), so the
  Base44 proxy host needs no extra allowlist. Do **not** export `LOVABLE_SANDBOX=1` or
  `DEV_SERVER__PROJECT_PATH`: `@lovable.dev/vite-tanstack-config` then forces port 8080,
  strips `server.headers` and enables its own preview bridge.
- **CSP:** `.vite-plugins/security-headers.ts` emits `frame-ancestors 'self'` (and the
  full app CSP) from the dev-server plugin. The Base44 preview proxy handles iframe
  embedding — never loosen the app's own CSP to get the preview to show.
- **Verify it is up:** `curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/`
  must be 200, and the HTML must contain the dev-server signature
  `/src/styles.css` (a hashed `/assets/*.js` bundle would mean a production build got
  served and live reload is broken). Pages that render anonymously: `/`, `/showcase`,
  `/auth`, `/pricing`, `/docs`, `/people`. The showcase must list project cards —
  a "by Black Whole Builder" author line on every card is the signature of the missing
  service role key, not a UI bug.
- **Checks:** there is no test suite. `npm run lint`, `npx tsc --noEmit`
  (`npm run lint`, `docker compose -f docker-compose.base44.yml exec -T web npx tsc --noEmit`).
  `scripts/run-verification-tests.mjs` and the `site-watch` workflow both target
  production Supabase/hosted URLs and need real credentials — they are not sandbox
  checks.
- **"Failed to start" has one cause here, and it is not the app code:** the sandbox
  host carries no `node_modules`, so a start that skips dependency installation dies
  immediately with `sh: 1: vite: not found` and nothing ever listens on port 3000.
  A branch without `docker-compose.base44.yml` + `.base44/environment.json` therefore
  cannot serve a preview; with this compose the app builds, type-checks and boots
  clean (verified on `b21e17a` — the merge that "failed to start" is sound).
- **Two preview gotchas:** a black frame with a thin white line is the intro/splash
  overlay (`src/lib/splash.functions.ts`), not a crash — the hero appears after a
  couple of seconds. The platform SPA-navigation helper can also report
  `navigation_failed` on this app while the route *did* render (its content-change
  heuristic misfires on the shared SSR shell): catch that error and assert on the live
  DOM/`location.pathname` instead.
