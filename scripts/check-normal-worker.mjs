// Runs the real background route and viewer against isolated auth, database and model fixtures.
import { createRequire } from "node:module";
import http from "node:http";
import assert from "node:assert/strict";
import path from "node:path";
import { readFileSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
const root = process.cwd(),
  tmp = mkdtempSync(path.join(tmpdir(), "bw-normal-worker-"));
const require = createRequire(path.join(root, "package.json"));
const { build } = require("esbuild"),
  { chromium } = require("playwright-core");
const id = crypto.randomUUID(),
  owner = crypto.randomUUID(),
  ticket = crypto.randomUUID();
let run, job, delivery, server, browser, release, stream;
const requests = [],
  tick = (ms) => new Promise((r) => setTimeout(r, ms));
const fixtureDb = {
  auth: { getUser: async () => ({ data: { user: { id: owner } } }) },
  from(name) {
    const chain = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: async () => ({
        data:
          name === "projects"
            ? { id: "fixture" }
            : name === "games"
              ? null
              : { byok_enabled: false },
      }),
    };
    return chain;
  },
  async rpc(name, params) {
    if (name === "enqueue_normal_agent") {
      job = params;
      run.current_step = "Queued";
      return { error: null };
    }
    if (name === "take_normal_agent" && job && params.p_ticket === ticket && params.p_run === id) {
      const data = { body: job.p_body, origin: job.p_origin };
      job = null;
      return { data };
    }
    return { data: null };
  },
};
const actualFetch = globalThis.fetch;
globalThis.fixture = {
  agentRunsDb: () => fixtureDb,
  userClientFromRequest: () => fixtureDb,
  getAgentRun: async () => structuredClone(run),
  getActiveRun: async () => (run?.status === "running" ? run : null),
  listProjectRuns: async () => (run ? [structuredClone(run)] : []),
  markStaleRunsFailed: async () => 0,
  createAgentRun: async (input) =>
    (run = {
      ...input,
      id,
      user_id: owner,
      project_id: "fixture",
      status: "running",
      timeline: [],
      progress: { executor: "server" },
      current_step: "Preparing job",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
  updateAgentRun: async (_, patch) => Object.assign(run, patch),
  updateRunningAgentRun: async (_, patch, guard) => {
    if (run.status !== "running" || (guard?.drainId && run.progress.drainId !== guard.drainId))
      return false;
    Object.assign(run, structuredClone(patch), { updated_at: new Date().toISOString() });
    return true;
  },
  formatProgressSummary: () => "",
  formatFinalSummary: () => "Verified fixture",
};
const mocks = {
  "@tanstack/react-router": "export const createFileRoute=()=>v=>v",
  "@/lib/agent-runs.server":
    "export const {" +
    Object.keys(globalThis.fixture)
      .filter((k) => k !== "userClientFromRequest")
      .join(",") +
    "}=globalThis.fixture;",
  "@/lib/agent-auth.server": "export const {userClientFromRequest}=globalThis.fixture;",
  "@/lib/rate-limit":
    "export const sweepRateLimitBuckets=()=>{},checkRateLimit=()=>({ok:true}),rateLimited=()=>new Response(null,{status:429});",
  "@/lib/rate-limit-shared.server": "export const checkRateLimitShared=async()=>({ok:true});",
  "@/lib/ai-router.server": 'export const classifyRoute=()=>"build",ROUTE_PRICES={build:1};',
  "@/lib/site-gate.server": "export const assertVisitorAllowed=async()=>null;",
  "@/lib/usage-meter.server": "export const meterRunUsage=async()=>{};",
  "@/lib/fable-limit.server": "export const isFableAllowed=async()=>false;",
  "@/lib/credits.server":
    'export const CLASS_LEDGER_REASONS={},reserveRunCredits=async()=>"reserved",settleRunCredits=async()=>{},refundRunCredits=async()=>{};',
  "@/lib/watcher.functions": "export const reportWatcherError=async()=>{};",
  "@/integrations/supabase/client":
    'export const supabase={auth:{getSession:async()=>({data:{session:{access_token:"test"}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from:()=>{const q={select:()=>q,eq:()=>q,in:()=>q,order:async()=>({data:await fetch("/fixture-history").then(r=>r.json())})};return q}};',
};
const plugin = {
  name: "fixture",
  setup(b) {
    b.onResolve({ filter: /.*/ }, (a) =>
      a.path in mocks ? { path: a.path, namespace: "fixture" } : null,
    );
    b.onLoad({ filter: /.*/, namespace: "fixture" }, (a) => ({ contents: mocks[a.path] }));
  },
};
const base = {
  bundle: true,
  absWorkingDir: root,
  tsconfig: path.join(root, "tsconfig.json"),
  jsx: "automatic",
  plugins: [plugin],
  nodePaths: [path.join(root, "node_modules")],
  logLevel: "silent",
};
await build({
  ...base,
  platform: "node",
  format: "esm",
  entryPoints: ["src/routes/api/agent-background.ts"],
  outfile: tmp + "/route.mjs",
});
await build({
  ...base,
  platform: "browser",
  entryPoints: ["scripts/fixtures/normal-worker-viewer.tsx"],
  outfile: tmp + "/viewer.js",
  define: { "process.env.NODE_ENV": '"production"' },
});
process.env.NORMAL_AGENT_WORKER_ORIGIN = "https://fixture.invalid";
process.env.AGENT_GUARDIAN_SECRET = crypto.randomUUID();
const { Route } = await import(path.join(tmp, "route.mjs"));
const exhaustRepairs = process.env.TEST_REPAIR_EXHAUSTION === "1";
globalThis.fetch = async (url, opts) => {
  if (String(url) !== "https://fixture.invalid/api/build-chat") return actualFetch(url, opts);
  assert.equal(
    JSON.parse(opts.body).messages.at(-1).parts[0].text,
    "Test background worker recovery",
  );
  assert.ok(opts.headers["x-bg-agent-drain-id"]);
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(c) {
        stream = (e) => c.enqueue(encoder.encode("data: " + JSON.stringify(e) + "\n\n"));
        stream({ type: "data-phase", data: { phase: "plan", ts: 1 } });
        stream({ type: "data-skill", data: { id: "worker-recovery" } });
        release = () => {
          stream({
            type: "data-repair-budget",
            data: { failedChecks: exhaustRepairs ? 3 : 1, exhausted: exhaustRepairs },
          });
          stream({ type: "data-summary", data: { checksOk: true, commandsRun: 1 } });
          c.close();
        };
      },
    }),
  );
};
try {
  server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/fixture-history") {
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify(
          run?.status === "completed"
            ? [{ id: "final-message", role: "assistant", content: "Verified fixture", parts: null }]
            : [],
        ),
      );
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      requests.push(req.method + " " + url.pathname);
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const result = await Route.server.handlers[req.method]({
        request: new Request(url, {
          method: req.method,
          headers: req.headers,
          body: chunks.length ? Buffer.concat(chunks) : undefined,
        }),
      });
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(await result.text());
      return;
    }
    if (url.pathname === "/viewer.js" || url.pathname === "/viewer.css") {
      res.setHeader(
        "content-type",
        url.pathname.endsWith("js") ? "application/javascript" : "text/css",
      );
      res.end(readFileSync(tmp + url.pathname));
      return;
    }
    res.setHeader("content-type", "text/html");
    res.end(
      '<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/viewer.css"><div id="root"></div><script src="/viewer.js"></script>',
    );
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
    headless: true,
    args: ["--no-sandbox"],
  });
  let page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  page.on("pageerror", (e) => console.error("Page:", e.message));
  page.setDefaultTimeout(6000);
  await page.goto(origin);
  await page.getByText("Run", { exact: true }).click();
  await page.getByRole("status").getByText("Queued").waitFor();
  await page.close();
  assert.ok(job && !release);
  const callback = () =>
    Route.server.handlers.POST({
      request: new Request(origin + "/api/agent-background?worker=1", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-normal-job-ticket": ticket },
        body: JSON.stringify({ runId: id }),
      }),
    });
  delivery = callback();
  for (let i = 0; !release && i < 100; i++) await tick(100);
  assert.ok(release, "worker reached the model stream");
  assert.equal((await callback()).status, 403);
  stream({ type: "data-phase", data: { phase: "verify", ts: 2 } });
  await tick(1700);
  stream({ type: "data-ping" });
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  await page.goto(origin);
  await page.getByRole("status").getByText("Verifying").waitFor({ timeout: 10000 });
  await page.getByText("Background job recovery", { exact: false }).waitFor();
  assert.equal(
    await page.locator(".mission-orb i").evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.close();
  release();
  assert.equal((await delivery).status, 204);
  assert.equal(run.status, exhaustRepairs ? "failed" : "completed");
  assert.equal(run.progress.failedChecks, exhaustRepairs ? 3 : 1);
  page = await browser.newPage();
  await page.goto(origin);
  await page
    .getByRole("status")
    .getByText(exhaustRepairs ? "Failed" : "Completed", { exact: true })
    .waitFor();
  assert.equal(requests.filter((s) => s === "POST /api/agent-background").length, 1);
  assert.equal(requests.filter((s) => s.endsWith("/api/agent-handoff")).length, 0);
  console.log(
    `Chromium passed: submit, disconnect, reattach with skill and phase, disconnect, settle as ${run.status}, reopen. Single submission; reduced motion and 390px width passed.`,
  );
} finally {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
  rmSync(tmp, { recursive: true, force: true });
}
