# Normal Agent background execution

The Normal Agent can submit a job to Supabase and close the browser request immediately. The database sends a single-use job ticket to the Lovable server. The worker loads the saved request, claims the run lease and writes progress to the existing run record. Reopening the workspace reads that record.

## Enable on Lovable

1. Apply `supabase/migrations/20261120000000_normal_agent_worker.sql` to the Supabase database used by the app. The migration requires `pg_net` and `pg_cron` and permission to schedule the recovery job.
2. On the Lovable project, set the server environment variable `NORMAL_AGENT_WORKER_ORIGIN` to the HTTPS origin serving this revision's signed-in application, for example `https://app.blackwhole.online`. Use the preview's own origin for a staging test. The callback must be reachable from Supabase. The existing database and model-provider credentials are used.
3. Publish the corresponding application revision. With the variable unset, new runs use the existing transport. To roll back, unset the variable for new submissions and keep the callback available until previously queued runs settle.

## Verify a deployment

Run `node scripts/check-normal-worker.mjs` locally for the isolated Chromium regression. It exercises the real workspace hook and worker handler with test authentication, storage, transport and model responses. Set `CHROMIUM_PATH` if your Chromium executable is outside the standard location.

Set `TEST_REPAIR_EXHAUSTION=1` to verify that a run which exhausts its repair budget stays failed even when a later summary claims passing checks. Normal Agent verification counts the initial failure plus two repair attempts across continuations and worker recovery. Once exhausted, the server blocks further modifying tools and records the failure.

The optional `node scripts/check-normal-queue.mjs` regression uses PGlite to exercise the migration's PostgreSQL functions and permissions with simulated HTTP delivery and scheduling. It accepts `PGLITE_MODULE` pointing to a separately installed PGlite entry point. The application has no runtime dependency on PGlite.

Submit a small request in an authorized test project. The submission response should immediately end with a run ID and `serverWorker: true`. Close the tab, check that the same run advances on the server, then reopen the project. Verify its task history, selected skills, final checks and preview. Repeat with a plan requiring approval and with a cancelled run. Approve publication separately.

The queue keeps the request body in a private table until the run settles. Recovery redelivers a silent job at most twice. A delivery consumes its ticket once. Lease checks fence subsequent tool calls. An external operation already in flight when a worker dies can still take effect. Inspect its recorded result before retrying an irreversible action.

For the normal Studio request path, feature flags, browser recording, fixture results and remaining hosted checks, see [Studio execution and verification](docs/normal-studio/README.md).
