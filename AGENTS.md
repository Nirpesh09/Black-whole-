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
- Account email templates share the new BLCW brand artwork as a readable PNG; the public wordmark and compact B glyph derive from the owner-supplied SVG. Preserve the logo proportions and use the compact glyph only for square slots.
- The Agent area uses a dark cyan agentic-grid backdrop whose scan paths animate only when streamed agent state is active; this keeps visual status grounded in real execution and respects reduced motion.
- Site-gate signing and request helpers live in a server-only module behind thin server functions; this prevents crypto from entering the browser bundle.
- Homepage presentation uses a scoped semantic theme with unframed sections and the existing shared prompt control; this preserves submission behavior while isolating homepage colors from app themes.
- Website fonts are bundled locally and buttons use shared global finish tokens; this keeps typography reliable and rounds legacy controls without changing their behavior.
- Browser automation drivers load only inside browser actions with guarded failures; a driver initialization error must never prevent unrelated website pages from opening.
- The product splits across two hosts via src/lib/app-host.ts: blackwhole.online/www serve pre-signup marketing pages while app.blackwhole.online serves auth and the signed-in app; host checks must return false on previews so single-origin preview behavior never changes.
- Successful authentication must navigate on the origin that stored the session, including legacy marketing-host callbacks; browser localStorage is origin-scoped, so post-login cross-host redirects require a secure session handoff first.
- Games are 3D by default (src/lib/game-mode.ts decides 2D only on explicit request) and load three.js only from the self-hosted public/vendor/three copy via import map; game iframes run offline with no CDNs.
- Standalone project settings escape the workspace detail route's nesting because that page has no child outlet; saved Superagent history consumes server-mapped UI message parts and seeds the SDK with its messages option to preserve text and tool results.
- Legacy external-backend Telegram queries use a narrow server-only contract adapter over the existing client; this keeps absent managed-schema tables out of generated types without changing credentials or access checks.
- Background build completion distinguishes terminal blocker reports from unfinished tasks; this prevents automatic continuation from replacing honest failed-check summaries with chat failures while keeping verification results unchanged.
- Password authentication reuses only server-validated human-verification cookies, scoped to the serving host (shared only on the app's custom domain); this avoids revalidating consumed challenge tokens without bypassing verification.
- The visible Google sign-in control uses the managed OAuth helper and a public same-origin return URL; this avoids custom-client and iframe-overlay failures while preserving origin-scoped sessions.
- Background run storage reuses the shared server admin client; this keeps endpoint/key pairing and opaque-key transport consistent with other privileged operations.
- The normal timeline consumes recorded background lines and tasks when detailed operation parts are absent; this preserves live visibility without inventing tool calls or successful outcomes.
- Superagent failures after partial text append a persistent interruption notice without replaying inference; early provider errors remain hidden until fallback is exhausted.

- Build history compaction removes text-only failure notices and redundant continuation prompts while restoring a real user request; repeated failures must not erase the build brief.
- Publish blockers remain visible in the dialog and require explicit agent repair; never disguise missing pages or form actions as homepage links.
- Badge listing filters owner-only achievements using the server-validated owner result; client visibility is not the authorization boundary.
- Agent provider streams must be explicitly consumed before fallback decisions and measured summaries; SDK writer.merge schedules consumption and is not awaitable.
- Workspace publishing reads the active durable file set server-side; a re-opened preview document is never assumed to contain all destination pages.
- Chat endpoints keep only assistant turns matching server-stored replies (src/lib/trusted-history.ts); client-sent history must never inject assistant messages.
- OAuth and checkout return URLs are allowlisted to our own hosts; X-Ray picks fill the composer and never auto-send, because preview code can forge frame messages.
- The homepage is the user-supplied scroll-story landing in src/components/home/BlackWholeLanding.tsx; edit only branding/links there, add new content as sections below it.
- AdSense/SEO: blog articles under MIN_INDEXABLE_WORDS are noindexed, ad-free and hidden from sitemap, blog list, guides/examples and next/prev (src/lib/blog-posts.ts isIndexablePost); thin pages caused the "Low value content" rejection.
