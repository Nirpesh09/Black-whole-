/**
 * Backend map — what actually runs behind a Black Whole request.
 *
 * This is a read-only description of the deployed system: the request entry
 * points, the agent runtime, the data layer, the model gateway and the
 * publishing path. It is intentionally descriptive only. No keys, tokens,
 * secrets, environment values, table contents or customer data live here, and
 * nothing in this file can execute a backend action.
 */

export type BackendNode = {
  name: string;
  path?: string;
  what: string;
};

export type BackendLayer = {
  id: string;
  title: string;
  summary: string;
  nodes: BackendNode[];
};

export const REQUEST_FLOW: { step: string; where: string; what: string }[] = [
  {
    step: "1",
    where: "Browser",
    what: "The dashboard composer posts your prompt, the selected build target and your session to the build API.",
  },
  {
    step: "2",
    where: "/api/build-chat",
    what: "The edge validates the session, checks credits and rate limits, then opens a streaming (SSE) response.",
  },
  {
    step: "3",
    where: "agent-brain",
    what: "The runtime loads the project, its files, the skillbook and the permanent rules, then starts the tool loop.",
  },
  {
    step: "4",
    where: "ai-router",
    what: "Each model call is routed to a healthy provider pool. A failed leg is retried on the next candidate, never shown to you.",
  },
  {
    step: "5",
    where: "Tools",
    what: "write_file, apply_patch, install_packages and run_command change the real project on disk inside the sandbox.",
  },
  {
    step: "6",
    where: "project-checks",
    what: "The build is verified: files exist, dependencies resolve, the app compiles and the preview answers before it is called done.",
  },
  {
    step: "7",
    where: "Preview",
    what: "The result is served from a token-scoped preview route so you can open it before publishing.",
  },
  {
    step: "8",
    where: "Publish",
    what: "A publish writes the project to the site repository, then the host builds and serves it on your domain.",
  },
];

export const BACKEND_LAYERS: BackendLayer[] = [
  {
    id: "entry",
    title: "Request entry points",
    summary:
      "Every public and internal HTTP surface the product exposes. Each one validates its own session or shared secret before it does any work.",
    nodes: [
      { name: "Build chat", path: "/api/build-chat", what: "Streaming build endpoint for the normal builder: prompt in, tool loop and file writes out." },
      { name: "Superagent chat", path: "/api/superagent-chat", what: "Streaming chat for the superagent, with chapters for long runs and a guard against dropped streams." },
      { name: "Durable run", path: "/api/agent-durable", what: "Starts or resumes a long run that must survive a restart." },
      { name: "Durable stream", path: "/api/agent-durable-stream", what: "Reattaches a browser to a run that is already executing server side." },
      { name: "Background drain", path: "/api/agent-background", what: "Keeps a run moving when the tab closes, authenticated by the run record plus a guardian secret." },
      { name: "Scheduler", path: "/api/agent-scheduler", what: "Wakes queued work on time: deferred steps, retries and scheduled checks." },
      { name: "Handoff", path: "/api/agent-handoff", what: "Moves an in-flight run between transports without losing its tool state." },
      { name: "Self heal", path: "/api/agent-heal", what: "Detects a stalled run and restarts it from its last checkpoint." },
      { name: "Health", path: "/api/health", what: "Reports whether the runtime, database and provider pools answer, without exposing values." },
      { name: "Preview", path: "/api/preview/[projectId]", what: "Serves a project preview behind a short-lived signed token." },
      { name: "Project assets", path: "/api/project-assets", what: "Uploads and serves images and files that belong to one project." },
      { name: "Site view", path: "/api/site-view", what: "Public hit counter for published sites." },
      { name: "Site alert", path: "/api/site-alert", what: "Receives availability alerts for published sites and stores the event." },
      { name: "Error report", path: "/api/report-error", what: "Collects a runtime error with context so it can be reproduced, not guessed at." },
      { name: "Telegram webhook", path: "/api/telegram-webhook", what: "Receives bot updates, queues them in webhook_events and acknowledges immediately." },
      { name: "Telegram bridge", path: "/api/telegram-bridge", what: "Sends the agent reply back to the chat that asked for it." },
      { name: "Email update", path: "/api/update-email", what: "Handles the double-opt-in address change flow." },
      { name: "War room", path: "/api/war-room", what: "Owner-only console for live system state and interventions." },
    ],
  },
  {
    id: "agent",
    title: "Agent runtime",
    summary:
      "The part that turns a prompt into work. Runs are durable records, not one connection, so a refresh, a timeout or a crashed tab does not cancel your build.",
    nodes: [
      { name: "agent-brain.server", what: "Owns the tool loop: system prompt, armed skills, tool calls, repairs and the final report." },
      { name: "durable-agent.server", what: "Persists each run and its steps so it can resume exactly where it stopped." },
      { name: "agent-runs.server", what: "Claim, lease and release of a run, so two workers never act on the same job." },
      { name: "agent-tool-policy", what: "Decides which tools are allowed for the current phase and plan." },
      { name: "agent-tool-repair", what: "Rejects a malformed tool call and makes the model correct it instead of failing the run." },
      { name: "agent-skillbook", what: "Arms specialist skills (Node.js setup, 3D games, publishing, SEO) before code is written." },
      { name: "agent-verify.server", what: "Proves the change compiles and renders before the model claims it is finished." },
      { name: "project-checks.server", what: "Runs the real checks: file presence, dependency install, build, preview response." },
      { name: "agent-sandbox.server", what: "Isolated workspace where installs and commands actually run." },
      { name: "checkpoint-context.server", what: "Compresses earlier decisions into resumable state so context is never rebuilt from scratch." },
      { name: "credits.server", what: "Charges a run in build credits and blocks it when the balance is short." },
    ],
  },
  {
    id: "models",
    title: "Model gateway and routing",
    summary:
      "No single provider is a dependency. Prompts are classified, then sent to a pool with per-leg failover, so one outage degrades speed instead of stopping work.",
    nodes: [
      { name: "ai-router.server", what: "Classifies the request (conversation, real action, code generation) and selects a gateway class." },
      { name: "ai-gateway.server", what: "Normalises streaming, tool calls and errors across providers behind one interface." },
      { name: "Provider pools", what: "Multiple keys and providers per leg, rotated by health and quota; a failed leg silently moves to the next." },
      { name: "providers.server", what: "Provider registry: model lists, quota surfaces and balance checks, with credentials read from the environment only." },
      { name: "ai-errors", what: "Turns provider noise into one honest error the UI can show." },
    ],
  },
  {
    id: "data",
    title: "Data and identity",
    summary:
      "Postgres with row-level security. A user can only reach their own rows, and admin access is a separate server-side check, not a client flag.",
    nodes: [
      { name: "Supabase Postgres", what: "Primary store. Sixty-four migrations define the schema and its policies." },
      { name: "Row-level security", what: "Every user-facing table is scoped to the authenticated owner; admins read through a service role." },
      { name: "agent_threads, agent_events", what: "Conversation history and the append-only event ledger a run replays from." },
      { name: "durable_agent_runs", what: "One row per run: state, step, lease, checkpoint and outcome." },
      { name: "agent_files, agent_generated_apps", what: "Project files and the apps produced from them." },
      { name: "project_checkpoints", what: "Named restore points, so a bad edit can be rolled back." },
      { name: "site_error_events, issue_reports", what: "Production errors with the context needed to reproduce them." },
      { name: "webhook_events", what: "Inbound events queued once and processed exactly once." },
      { name: "Storage", what: "Uploaded images and generated files, served through signed URLs." },
    ],
  },
  {
    id: "integrations",
    title: "Integrations and publishing",
    summary:
      "The outward edges: chat channels, source control, hosting and the ad network. Each credential is stored encrypted server side and never sent to a browser.",
    nodes: [
      { name: "GitHub", what: "The site repository receives the exact commit that was built and verified." },
      { name: "Hosting build", what: "The host pulls the commit, runs the production build and serves the domain." },
      { name: "Telegram", what: "Webhook in, reply out, so the same agent works from a phone." },
      { name: "Connectors", what: "OAuth services a user authorises, with credentials encrypted at rest." },
      { name: "AdSense and ads.txt", what: "Ad slots and the authorised-seller file, loaded only after consent." },
      { name: "Cloudflare Turnstile", what: "Bot protection on public forms and sign-up." },
    ],
  },
  {
    id: "watch",
    title: "Observability and safety",
    summary:
      "How the system notices its own failures. Nothing here is decorative: each piece exists because a real incident needed it.",
    nodes: [
      { name: "Site alerts", what: "A published site that stops answering raises an event with the status and the URL." },
      { name: "Error reports", what: "Runtime errors arrive with route, user agent and stack, not just a message." },
      { name: "War room and admin health", what: "One owner-only page showing pool health, queue depth and recent failures." },
      { name: "Security headers", what: "A strict content security policy on the app, a looser one only for sandboxed user sites." },
      { name: "Rate limits", what: "Per-route limits on builds, chat and webhooks to keep one client from exhausting a pool." },
      { name: "Guarded approvals", what: "Destructive actions ask first, and a denied action is never retried through another route." },
    ],
  },
];

export const COUNTS = {
  apiEndpoints: 18,
  serverModules: 41,
  serverFunctions: 57,
  databaseMigrations: 64,
  coreTables: 24,
};
