# Normal Studio execution and verification

This record covers the normal website and app builder on branch `codex/normal-agent-workspace`. The starting branch tip was `5eba1d44e1aadcf144028b46acf135c6b45f86cc`. The audit reference `89a13a526e2270117279c9dd546fb003276c493c` and the branch had diverged. The local browser evidence below exercises the branch implementation.

## How a turn reaches Studio

1. The authenticated dashboard creates the project and navigates to `/workspace/$projectId`. The React/TanStack Start workspace opens BuildChat. The opening brief and later edits use the workspace chat and its background hook.
2. The hook posts to `/api/agent-background`. The route authenticates the caller, checks project access and derives a run ID from the user, project and submitted turn ID. A duplicate submission can reattach to the same run. A new accepted turn reserves credits and saves its user message.
3. With the server worker configured, Supabase delivers a private single-use job ticket. The worker claims its lease and drains `/api/build-chat`. The latter handles model selection, entitlements, provider credentials, instructions and tool policy. The separate `agent-durable` routes do not own this Studio flow.
4. The worker records tasks and tool calls in `agent_runs`. Studio reads a snapshot and optionally watches committed updates. A reconnect reads the latest snapshot and recent activity. The retained log is bounded. Longer runs still need a persistent ordered event ledger for full replay.
5. Normal project files live in Supabase `messages` file rows, grouped by file-set ID. A follow-up edit pages through the pinned set before modifying it. A read error stops the edit. Older projects without a file-set ID use the existing loader. Stored previews use `projects.preview_html`. Project checkpoints and credit operations use the existing Supabase migrations. The Drizzle schema does not define these Studio tables.
6. The final automatic check records a SHA-256 digest of the checked paths and contents. A subsequent change to that set invalidates the check at completion. The worker confirms the assistant message persisted for this run before settling a successful turn. On a missing receipt or exhausted verification budget it records a failure and invokes the existing refund path. The user can inspect files and activity before retrying.

## Redacted local run trace

| Action | Observed result |
| --- | --- |
| Submit the order-page request from BuildChat, close the page, replay the submission | Same run A, one saved user receipt, one credit reservation |
| Claim A and open a second viewer while the fixture issues a read | Duplicate ticket rejected. One Now card showed “Reading index.html” and retained its parent task |
| Return a tool result, write the fixture file and run project checks | Temporary index.html passed the production static checker |
| Finish A and click “Pack order” in the preview iframe | Button changed to “Packed”. The worker confirmed the saved reply. One settlement, zero refunds |
| Reopen the settled run | Completed status restored |
| Independently withhold the reply, exhaust the repair budget, or inject quota failure | Failed run, zero settlements and one refund in each fixture scenario |

The fixture uses Chromium, the Studio composer, background hook, worker HTTP handler and static checker. It substitutes authentication, database, billing, provider, file tool and preview hosting. The run tests provide no measurement of hosted provider reliability or live credit costs. The PostgreSQL queue check uses PGlite with simulated HTTP delivery and scheduling.

## Watching a run

![Eight-second excerpt of the pending preview as Studio changes tools](tool-motion.gif)

A warm dot-matrix eclipse breathes during planning. A file read draws a folded page, an edit draws a pencil, a command draws a terminal prompt, and a check draws a lens. Studio reads the tool name and ID from the worker's execution log. While the cells change, the activity label stays on its baseline. A confirmed completion resolves to a check. A failed run leaves a cross, cancellation leaves a dash, and approval leaves two pause bars. The adjacent text carries the same information with reduced motion enabled.

One 2.8-second breath follows the visible Now card, pending preview, or Mission Control header. The marks share a clock so switching panes preserves the phase. Queue and connection waits are still. A hidden document pauses the breath. Verified preview content accepts input underneath a brief, pointer-transparent fade.

The recording shows the Studio components connected to the local worker fixture, including its simulated read, write, command, and check events. The screenshot shows the desktop layout with the activity log expanded. [Watch the Studio recording](studio-motion.webm) · [View the desktop screenshot](activity.png)

The design references were the Codex terminal working indicator and Claude Code's reduced-motion behavior. [Codex status indicator](https://github.com/openai/codex/blob/main/codex-rs/tui/src/status_indicator_widget.rs) · [Claude Code interface settings](https://code.claude.com/docs/en/settings-reference#prefersreducedmotion)

## Reproduce checks

Use the repository dependencies and Chromium. Set `CHROMIUM_PATH` if necessary. Each browser command starts a loopback server.

```sh
node --import tsx src/lib/studio-files.check.ts
node --import tsx src/lib/studio-revision.check.ts
for check in agent-tool-policy game-mode execution-log normal-preview-state agent-task-graph; do
  node --import tsx "src/lib/$check.check.ts" || exit 1
done
NORMAL_AGENT_LIVE_SNAPSHOTS=1 node scripts/check-normal-worker.mjs
NORMAL_AGENT_LIVE_SNAPSHOTS=1 TEST_SIGNAL_STOP=1 node scripts/check-normal-worker.mjs
TEST_MISSING_REPLY=1 node scripts/check-normal-worker.mjs
TEST_MODEL_QUOTA=1 node scripts/check-normal-worker.mjs
TEST_REPAIR_EXHAUSTION=1 node scripts/check-normal-worker.mjs
node scripts/check-normal-queue.mjs
npx --no-install tsc --noEmit
npm run build
```

The queue check accepts `PGLITE_MODULE` pointing to an installed PGlite module. The browser fixture checks the Studio chat at 360, 390 and 1280 px, verifies the document visibility and reduced-motion behaviors, and counts looping marks during a pane handoff. The Stop scenario injects a failed status request and a paused snapshot, restores the real polling path, clicks Studio's Stop button, and reloads the cancelled result. Set `STUDIO_SCREENSHOT` to a PNG path to capture the activity view. Set `STUDIO_MOTION_DIR` to an existing directory to record a separate viewer at normal speed. Recording requires Playwright's FFmpeg executable. App users need no additional configuration for the animation.

## Configuration and rollback

This change adds no database migration. Leave `NORMAL_AGENT_LIVE_SNAPSHOTS` unset to use the existing polling path. Enabling it with `1` requires working Supabase Realtime updates for the actual project's `public.agent_runs` table. The viewer continues polling when updates are unavailable. Confirm the database target with the Lovable project owner before making any publication or migration change. The repository's Supabase project reference differs from the local build target.

Set `NORMAL_AGENT_TURN_HISTORY=0` to use the old submission contract for new turns. Existing history stays in place. For a code rollback, drain active runs and revert the branch commits through Git. The worker's origin, queue prerequisites and rollback steps are in [the worker guide](../../NORMAL_AGENT_WORKER.md).

## Next validation and engineering work

1. In an authorized Lovable preview pinned to the branch, submit one new build and one follow-up against a real provider, sandbox and database. Record the revision, receipt, credit entries and an exercised preview interaction. Exercise a permitted primary-provider fallback and forced exhaustion separately.
2. Fence file writes and credit settlement transactionally against worker ownership. Reconcile an interrupted command and its file changes before takeover. Test cancellation during the actual write.
3. Extend evidence to durable per-event cursors, exact command diffs, revision-bound browser reports and screenshots. Verify collaborator access, checkpoint restore, screen-reader behavior and shared OS and Superagent entry points in staging.

## Normal Agent working indicator

During confirmed activity, Studio displays an emerald radial glyph below the timeline. Its decorative word holds for 2.8 seconds and overwrites in place over 750 ms. The tool label above it describes the actual operation. Reduced motion shows a still glyph and “Working…”. Waiting and terminal states remove the ambient indicator. The timer uses the run start timestamp, and the count covers distinct tool IDs in the retained execution log.

Tool rows disclose their call ID and elapsed duration when both timestamps are present. The public progress disclosure uses the worker's public opening. Studio follows the live edge until the reader scrolls away, then offers “Jump to live”. Existing plan approval and Stop controls continue through their established server paths.

The background snapshots used here do not supply arbitrary per-tool permission decisions, full terminal output, or token-level public commentary. Those parts of the animation specification require additional server events. The earlier recording above documents the previous presentation.
