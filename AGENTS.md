## Base44 sandbox setup

- **Runtime**: `oven/bun:1` image, source bind-mounted at `/app`, deps in a named volume (`web_node_modules`).
- **Start**: `docker compose -f docker-compose.base44.yml up -d`. Dev server is `bun run dev` (Vite + TanStack Start SSR) on port 3000.
- **Package manager**: bun (`bun.lock` is the lockfile). The repo's `bunfig.toml` sets a 24h supply-chain guard (`minimumReleaseAge = 86400`); the compose command overrides it with `BUN_CONFIG_MINIMUM_RELEASE_AGE=0` so a freshly-published dep can't block the sandbox install.
- **Healthcheck**: `oven/bun:1` has no curl/wget — the compose healthcheck uses `bun -e "fetch(...)"` against `http://localhost:3000/`.
- **Vite host config**: `vite.config.ts` already sets `server.host: "0.0.0.0"` and `server.allowedHosts: true`, so the preview origin is accepted with no extra config.
- **Supabase**: The app talks to a hosted Supabase project for auth + data. `vite.config.ts` bakes fallback values from `supabase/config.toml` (project `eaeluuiwakbgtcdlytia`) into `define`, so the homepage renders without credentials — but auth, dashboard, workspace, and other authenticated features need real `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` (delivered via `/run/base44/app.env`).
- **No local database needed**: the app uses Supabase directly via its JS client; the `drizzle/` schema and `server/replit_integrations/` are Replit scaffolding not imported by the TanStack Start app.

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
- Welcome emails run during authenticated account bootstrap/read, derive recipients from verified auth records, use managed-send idempotency and server-only app metadata, and exclude accounts predating activation; this covers password and OAuth sign-ins without bulk sends or email tables.
- Account email templates share one React Email brand layout and an animated existing-logo asset with a readable first frame; this keeps branding consistent across email clients without scripts or CSS animation dependencies.
- The Agent area uses a dark cyan agentic-grid backdrop whose scan paths animate only when streamed agent state is active; this keeps visual status grounded in real execution and respects reduced motion.
- Site-gate signing and request helpers live in a server-only module behind thin server functions; this prevents crypto from entering the browser bundle.
