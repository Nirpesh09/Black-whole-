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

## Base44 dev environment

This is a Lovable-built **TanStack Start** app (Vite SSR via Nitro). It runs as a
single Vite dev server — no separate backend process or local database.

### Running here
- `docker compose -f docker-compose.base44.yml up -d` boots it on host port 3000.
- The container is `node:22-slim`, bind-mounts the repo at `/app`, runs
  `npm install` then `npx vite dev --port 3000 --host 0.0.0.0 --strictPort`.
- `vite.config.ts` already sets `server.host: 0.0.0.0` + `allowedHosts: true`, so
  the preview's external hostname works without changes.

### Gotchas
- `package-lock.json` shipped with two `resolved` tarball URLs pointing at the
  Replit-internal package firewall (`package-firewall.replit.local`), which is
  unreachable outside Replit. They were rewritten to `registry.npmjs.org`. If a
  fresh clone reintroduces them, run the same sed fix.
- `server/db.ts` and `server/replit_integrations/**` are leftover Lovable
  express-template code that imports a non-existent `@shared/schema`. They are
  NOT part of the TanStack Start boot path (which uses `src/server.ts`), so they
  don't need `DATABASE_URL` and can be ignored.
- Public Supabase values (URL + publishable key) are baked into
  `.env.base44-defaults` (sourced from `.replit` userenv) and also have a fallback
  in `vite.config.ts`. The app boots and renders with only these.

### Secrets (none required to boot)
- `GOOGLE_GENERATIVE_AI_API_KEY` (or `LOVABLE_API_KEY`) — needed only to actually
  run the AI agent/builder.
- `SUPABASE_SERVICE_ROLE_KEY` — needed only for server-side admin operations.
- Stripe / Tavily / Mistral keys are optional feature-specific integrations.

