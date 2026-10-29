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
- The Normal Agent recalls the user's saved memories before the model is called (`src/lib/agent-memory.server.ts`, ranking rows from `public.agent_memory` — the same table the Memory page and the `remember` tool use), injects them into the system prompt, and streams them as one `data-memory` part that the chat renders as the "Remembered N memories" row. Recall is an enhancement: a failure returns no memories and never fails a run. Build-mode plans (`propose_plan` with `awaiting_approval !== true`) are shown by `PlanEvidence`; the approval-gated Plan-mode card stays the only interactive plan surface.
- Normal workspace chat has a scoped semantic theme and a shared live-state working mark; presentation changes must not alter task execution or leak into the game studio.
- Welcome emails run during authenticated account bootstrap/read, derive recipients from verified auth records, use managed-send idempotency and server-only app metadata, and exclude accounts predating activation; this covers password and OAuth sign-ins without bulk sends or email tables.
- Account email templates share one React Email brand layout and an animated existing-logo asset with a readable first frame; this keeps branding consistent across email clients without scripts or CSS animation dependencies.
- The Agent area uses a dark cyan agentic-grid backdrop whose scan paths animate only when streamed agent state is active; this keeps visual status grounded in real execution and respects reduced motion.
- Site-gate signing and request helpers live in a server-only module behind thin server functions; this prevents crypto from entering the browser bundle.
- Homepage presentation uses a scoped semantic theme with unframed sections and the existing shared prompt control; this preserves submission behavior while isolating homepage colors from app themes.
- Website fonts are bundled locally and buttons use shared global finish tokens; this keeps typography reliable and rounds legacy controls without changing their behavior.
- Browser automation drivers load only inside browser actions with guarded failures; a driver initialization error must never prevent unrelated website pages from opening.
- The product splits across two hosts via src/lib/app-host.ts: blackwhole.online/www serve pre-signup marketing pages while app.blackwhole.online serves auth and the signed-in app; host checks must return false on previews so single-origin preview behavior never changes.

## Running in the Base44 sandbox

- `docker compose -f docker-compose.base44.yml up -d --build` is the whole setup. It runs a plain `node:22-bookworm` service with the repo bind-mounted at `/app` and Vite's dev server (`npm run dev`, `PORT=3000`) serving the cloned source on host port 3000 — never a prebuilt bundle, so edits appear live.
- Dependencies install on container start, keyed to a hash of `package-lock.json` (npm is the package manager here; the stamp file lives in the `node_modules` named volume). Change `package-lock.json` and the next start reinstalls; otherwise repeat boots skip the install.
- There is **no local database service and nothing to migrate**. The data layer is a hosted Supabase project, and `src/integrations/supabase/client.ts` plus `client.server.ts` deliberately *redirect* `SUPABASE_URL` away from the paused project in `.env` (`eaeluuiwakbgtcdlytia`) to the pinned live project `jmzinowvcsffqcqycsuw`. That pinned-substitution guard is intentional — do not "fix" the `.env` URL to match, and do not repoint those constants.
- `supabase/migrations/` are applied to that hosted project with the Supabase CLI, not from this compose file.
- The server-side admin client throws or 401s without `SUPABASE_SERVICE_ROLE_KEY` (alias `BW_SERVICE_ROLE_KEY`); AI features need `LOVABLE_API_KEY` or `GEMINI_API_KEY`. These come from the user as secrets (`/run/base44/app.env`), so the app boots and renders without them but admin/AI calls fail.
- Verification helpers: `npm run lint` and `node scripts/run-verification-tests.mjs` (the latter needs `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` in the environment, so run it inside the `web` container with the secrets file loaded).
