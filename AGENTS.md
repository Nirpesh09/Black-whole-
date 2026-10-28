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

<!-- BASE44:BEGIN -->
## Base44 sandbox notes

- The Base44 preview sandbox runs this repo through `docker-compose.base44.yml` only
  (`docker compose -f docker-compose.base44.yml up -d --build`). Lovable/Replit/production
  keep using their own workflows; never run the repo's production build for preview.
- The single service `web` is the Vite dev server on host port 3000, started from the
  bind-mounted clone so edits hot-reload. `node_modules` lives in a Docker named volume and
  is installed with `npm ci` from `package-lock.json` at container start — a dependency
  change therefore needs `docker compose -f docker-compose.base44.yml up -d --force-recreate`.
- There is no local database or queue: the app talks to hosted Supabase using the keys in the
  repo's tracked `.env`. `server/db.ts` (Replit leftover, `DATABASE_URL`) is not imported by
  the app and is not required to boot.
- Agent/AI calls need provider keys that are NOT in the repo (e.g. `LOVABLE_API_KEY`,
  `OPENAI_API_KEY`/`AI_INTEGRATIONS_OPENAI_API_KEY`, `GEMINI_API_KEY`, plus Stripe, Resend,
  GitHub OAuth). The app boots without them; those features fail until they are added as
  Base44 secrets, which are delivered to `/run/base44/app.env` (wired into the `web` service).
- `src/server.ts` ignores the dev server's generic h3 500 when the client that asked for
  it has already disconnected (`request.signal.aborted`), so an aborted page load does not
  log a fake "h3 swallowed SSR error". Seen once in the sandbox when the preview browser
  replaced a document mid-render; it is a client-disconnect artifact, not an app fault.
- Verify the app is alive with
  `docker compose -f docker-compose.base44.yml exec -T web node -e "fetch('http://127.0.0.1:3000/').then(r=>console.log(r.status))"`.
  There is no test suite or lint gate wired for the sandbox; `npm run lint` runs ESLint inside
  the `web` container if needed.
<!-- BASE44:END -->
