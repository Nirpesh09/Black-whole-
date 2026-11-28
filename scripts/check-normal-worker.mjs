// Runs the real background route and viewer against isolated auth, database and model fixtures.
import { createRequire } from "node:module";
import http from "node:http";
import assert from "node:assert/strict";
import path from "node:path";
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
const root = process.cwd(),
  tmp = mkdtempSync(path.join(tmpdir(), "bw-normal-worker-"));
const require = createRequire(path.join(root, "package.json"));
const { build } = require("esbuild"),
  { chromium } = require("playwright-core");
let id = crypto.randomUUID();
const owner = crypto.randomUUID(),
  ticket = crypto.randomUUID();
let run, job, delivery, server, browser, release, stream, closeModelStream;
const requests = [],
  tick = (ms) => new Promise((r) => setTimeout(r, ms));
const listeners = new Set();
let subscriptions = 0;
const fixtureDb = {
  channel() {
    const channel = {
      on(_event, filter, callback) {
        assert.equal(filter.filter, "id=eq." + id);
        channel.notify = () => callback({ new: structuredClone(run) });
        return channel;
      },
      subscribe(callback) {
        subscriptions++;
        listeners.add(channel);
        callback("SUBSCRIBED");
        return channel;
      },
    };
    return channel;
  },
  async removeChannel(channel) {
    listeners.delete(channel);
  },
  auth: { getUser: async () => ({ data: { user: { id: owner } } }) },
  from(name) {
    const filters = {};
    const chain = {
      insert: async (row) => {
        assert.equal(name, "messages");
        if (row.role === "user") userReceipt = row;
        else if (row.role === "assistant") stoppedReply = { ...row, id: crypto.randomUUID() };
        return { error: null };
      },
      select: () => chain,
      eq: (key, value) => {
        filters[key] = value;
        return chain;
      },
      maybeSingle: async () => ({
        data:
          name === "messages"
            ? !missingReply &&
              filters.id === replyId &&
              filters["parts->>studioRunId"] === id &&
              savedFile
              ? { id: replyId }
              : null
            : name === "projects"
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
  getAgentRun: async (key) => (key === run?.id ? structuredClone(run) : null),
  getActiveRun: async () => (run?.status === "running" ? run : null),
  listProjectRuns: async () => (run ? [structuredClone(run)] : []),
  markStaleRunsFailed: async () => 0,
  createAgentRun: async (input) => {
    id = input.id ?? id;
    return (run = {
      ...input,
      id,
      user_id: owner,
      project_id: "fixture",
      status: "running",
      timeline: [],
      progress: { executor: "server", turnHistory: true },
      current_step: "Preparing job",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  },
  updateAgentRun: async (_, patch) => Object.assign(run, patch),
  updateRunningAgentRun: async (_, patch, guard) => {
    if (run.status !== "running" || (guard?.drainId && run.progress.drainId !== guard.drainId))
      return false;
    Object.assign(run, structuredClone(patch), { updated_at: new Date().toISOString() });
    for (const channel of listeners) channel.notify();
    return true;
  },
  formatProgressSummary: () => "",
  formatFinalSummary: () => "Verified fixture",
};
const mocks = {
  "@tanstack/react-router":
    "export const createFileRoute=()=>v=>v, useNavigate=()=>()=>{}, Link='a';",
  "@tanstack/react-query": "export const useQuery=()=>({}),useQueryClient=()=>({});",
  "@tanstack/react-start": "export const useServerFn=fn=>fn;",
  "@/lib/agent-feedback.functions":
    "export const listAgentRatings=async()=>({}),rateAgentMessage=async()=>{},restorePreviewHtml=async()=>{};",
  "@/lib/checkpoints.functions": "export const trackBehavior=async()=>{};",
  "@/components/identity/user-identity":
    "export const useIdentity=()=>({tier:'free'}),UserMessageHeader=()=>null,UserMessageMeta=()=>null;",
  "@/components/agent/FablePicker": "export const useFableAccess=()=>({show:false});",
  "@/components/agent/FableModelBar":
    "export const useFableSelection=()=>['auto',()=>{}],FableModelBar=()=>null;",
  "@/components/agent/CreditPill": "export const CreditPill=()=>null;",
  "@/hooks/use-me": "export const useMe=()=>({});",
  "@/lib/website-templates/catalog": "export const WEBSITE_TEMPLATES=[];",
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
    'export const CLASS_LEDGER_REASONS={},reserveRunCredits=async()=>{globalThis.ledger.reserve++;return "reserved"},settleRunCredits=async()=>{globalThis.ledger.settle++},refundRunCredits=async()=>{globalThis.ledger.refund++};',
  "@/lib/watcher.functions": "export const reportWatcherError=async()=>{};",
  "@/integrations/supabase/client":
    'export const supabase={auth:{getUser:async()=>({data:{user:null}}),getSession:async()=>({data:{session:{access_token:"test"}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from:()=>{const q={select:()=>q,eq:()=>q,in:()=>q,order:async()=>({data:await fetch("/fixture-history").then(r=>r.json())})};return q}};',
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
await build({
  ...base,
  platform: "browser",
  entryPoints: ["scripts/fixtures/normal-studio-viewer.tsx"],
  outfile: tmp + "/studio.js",
  loader: { ".png": "dataurl", ".jpg": "dataurl", ".webp": "dataurl", ".svg": "dataurl" },
  define: { "process.env.NODE_ENV": '"production"' },
});
await build({
  ...base,
  platform: "node",
  format: "esm",
  entryPoints: ["src/lib/project-checks.server.ts"],
  outfile: tmp + "/checks.mjs",
});
const { runProjectChecks } = await import(path.join(tmp, "checks.mjs"));
const prompt = "Test background worker recovery";
const html = `<!doctype html><html><head><title>Order queue</title></head><body><main><h1>Orders</h1><button onclick="this.textContent='Packed'">Pack order</button></main></body></html>`;
let savedFile, replyId;
const ledger = { reserve: 0, settle: 0, refund: 0 };
globalThis.ledger = ledger;
let submittedBody;
let userReceipt, stoppedReply;
process.env.NORMAL_AGENT_WORKER_ORIGIN = "https://fixture.invalid";
process.env.AGENT_GUARDIAN_SECRET = crypto.randomUUID();
const { Route } = await import(path.join(tmp, "route.mjs"));
const missingReply = process.env.TEST_MISSING_REPLY === "1";
const exhaustRepairs = process.env.TEST_REPAIR_EXHAUSTION === "1";
globalThis.fetch = async (url, opts) => {
  if (String(url) !== "https://fixture.invalid/api/build-chat") return actualFetch(url, opts);
  assert.equal(
    JSON.parse(opts.body).messages.at(-1).parts[0].text,
    "Test background worker recovery",
  );
  assert.ok(opts.headers["x-bg-agent-drain-id"]);
  replyId = opts.headers["x-bg-reply-id"];
  assert.ok(replyId);
  if (process.env.TEST_MODEL_QUOTA === "1")
    return new Response("fixture exhausted", { status: 402 });
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(c) {
        closeModelStream = () => c.close();
        stream = (e) => c.enqueue(encoder.encode("data: " + JSON.stringify(e) + "\n\n"));
        stream({ type: "data-phase", data: { phase: "plan", ts: 1 } });
        stream({ type: "data-skill", data: { id: "worker-recovery" } });
        release = () => {
          writeFileSync(tmp + "/index.html", html);
          savedFile = { path: "index.html", content: readFileSync(tmp + "/index.html", "utf8") };
          assert.equal(runProjectChecks([savedFile]).ok, true);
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
    if (url.pathname === "/base.css") {
      const assets = path.join(root, ".output/public/assets");
      const file =
        existsSync(assets) && readdirSync(assets).find((name) => /^styles-.*\.css$/.test(name));
      res.setHeader("content-type", "text/css");
      res.end(file ? readFileSync(path.join(assets, file)) : "");
      return;
    }
    if (url.pathname === "/fixture-history") {
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify([
          { id: "previous", role: "assistant", content: "Earlier answer", parts: null },
          ...(userReceipt ? [userReceipt] : []),
          ...(stoppedReply ? [stoppedReply] : []),
          ...(run?.status === "completed"
            ? [
                {
                  id: replyId,
                  role: "assistant",
                  content: "Verified fixture",
                  parts: {
                    studioRunId: id,
                    ui: [
                      {
                        type: "tool-build_website",
                        toolCallId: "fixture-write",
                        state: "output-available",
                        output: { code: savedFile.content, allFiles: [savedFile] },
                      },
                      { type: "data-summary", data: { checksOk: true, added: 1 } },
                      { type: "text", text: "Order queue ready." },
                    ],
                  },
                },
              ]
            : []),
        ]),
      );
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      requests.push(req.method + " " + url.pathname);
      const chunks = [];
      for await (const c of req) chunks.push(c);
      if (req.method === "POST") submittedBody = Buffer.concat(chunks).toString();
      const abort = new AbortController();
      res.on("close", () => abort.abort());
      const result = await Route.server.handlers[req.method]({
        request: new Request(url, {
          signal: abort.signal,
          method: req.method,
          headers: req.headers,
          body: chunks.length ? Buffer.concat(chunks) : undefined,
        }),
      });
      res.writeHead(result.status, Object.fromEntries(result.headers));
      if (url.searchParams.has("watch") && result.body) {
        for await (const chunk of result.body) res.write(chunk);
        res.end();
      } else res.end(await result.text());
      return;
    }
    if (["/studio.js", "/studio.css", "/viewer.js", "/viewer.css"].includes(url.pathname)) {
      res.setHeader(
        "content-type",
        url.pathname.endsWith("js") ? "application/javascript" : "text/css",
      );
      res.end(readFileSync(tmp + url.pathname));
      return;
    }
    res.setHeader("content-type", "text/html");
    const entry = url.searchParams.has("studio") ? "studio" : "viewer";
    res.end(
      `<!doctype html><html data-bw-theme="black" class="dark"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/base.css"><link rel="stylesheet" href="/${entry}.css"><div id="root"></div><script src="/${entry}.js"></script>`,
    );
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = "http://127.0.0.1:" + server.address().port;
  const previewStudioUrl = origin + "?studio&preview-work";
  browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
    headless: true,
    args: ["--no-sandbox"],
  });
  let page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "no-preference",
  });
  page.on("pageerror", (e) => console.error("Page:", e.message));
  page.setDefaultTimeout(6000);
  await page.goto(previewStudioUrl);
  const composer = page.getByPlaceholder("Ask Black Whole to build or change anything…");
  await page.getByText("Earlier answer", { exact: true }).waitFor();
  await composer.fill(prompt);
  await composer.press("Enter");
  await page.locator(".bw-now").getByText("Queued").waitFor();
  const repeatingSignals = (p) =>
    p
      .locator(".studio-signal")
      .evaluateAll(
        (signals) =>
          signals
            .flatMap((signal) => signal.getAnimations({ subtree: true }))
            .filter((animation) => animation.effect.getTiming().iterations === Infinity).length,
      );
  const animationName = (element) => element.evaluate((el) => getComputedStyle(el).animationName);
  await page.locator('.mission-control[data-motion="waiting"]').waitFor();
  const pendingPreview = page.locator(".normal-preview-work-window");
  await pendingPreview.getByText("Queued", { exact: true }).waitFor();
  assert.equal(await pendingPreview.locator('[data-shape="pending"]').count(), 1);
  assert.equal(await repeatingSignals(page), 0, "The queued mark stays still");
  await page.close();
  assert.ok(job && !release);
  const replay = await Route.server.handlers.POST({
    request: new Request(origin + "/api/agent-background", {
      method: "POST",
      headers: { Authorization: "Bearer test", "Content-Type": "application/json" },
      body: submittedBody,
    }),
  });
  assert.match(await replay.text(), new RegExp(id));
  assert.equal(ledger.reserve, 1);
  assert.equal(userReceipt.id, id);
  const callback = () =>
    Route.server.handlers.POST({
      request: new Request(origin + "/api/agent-background?worker=1", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-normal-job-ticket": ticket },
        body: JSON.stringify({ runId: id }),
      }),
    });
  delivery = callback();
  if (process.env.TEST_MODEL_QUOTA === "1") {
    assert.equal((await delivery).status, 204);
    assert.equal(run.status, "failed");
    assert.match(run.error, /provider and available balance/);
    assert.deepEqual(ledger, { reserve: 1, settle: 0, refund: 1 });
    await pageAlreadyFailed();
    console.log("Quota fixture passed: one saved turn, error visible after reload and one refund.");
  } else if (process.env.TEST_SIGNAL_STOP === "1") {
    for (let i = 0; !stream && i < 100; i++) await tick(100);
    assert.ok(stream);
    await tick(1600);
    stream({ type: "data-ping" });
    page = await browser.newPage({ viewport: { width: 360, height: 740 } });
    const snapshotUrl = `**/api/agent-background?runId=${id}`;
    let disconnected = true;
    await page.route(snapshotUrl, (route) =>
      disconnected
        ? route.fulfill({ status: 503 })
        : route.fulfill({ json: { run: { ...run, current_step: "Paused" } } }),
    );
    await page.goto(previewStudioUrl);
    const card = page.locator(".bw-now");
    await card.getByText("Reconnecting", { exact: true }).waitFor();
    assert.equal(await card.locator(".studio-signal").getAttribute("data-shape"), "pending");
    assert.equal(await repeatingSignals(page), 0);
    disconnected = false;
    await card.getByText("Paused", { exact: true }).waitFor();
    assert.equal(await card.locator(".studio-signal").getAttribute("data-shape"), "pause");
    assert.equal(await repeatingSignals(page), 0);
    await page.unroute(snapshotUrl);
    await card.getByText("Planning", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await card.getByText("Cancelled", { exact: true }).waitFor();
    assert.equal(await card.locator(".studio-signal").getAttribute("data-shape"), "dash");
    assert.equal(await repeatingSignals(page), 0);
    closeModelStream();
    assert.equal((await delivery).status, 204);
    assert.equal(run.status, "stopped");
    await page.reload();
    await card.getByText("Cancelled", { exact: true }).waitFor();
    assert.equal(await repeatingSignals(page), 0);
    console.log(
      "Chromium passed: disconnected and paused fixture snapshots, resumed planning, Studio Stop and cancelled reload.",
    );
  } else {
    for (let i = 0; !release && i < 100; i++) await tick(100);
    assert.ok(release, "worker reached the model stream");
    assert.equal((await callback()).status, 403);
    await tick(1600);
    stream({ type: "data-ping" });
    const planning = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await planning.goto(origin + "?studio");
    const planCard = planning.locator('.bw-now[data-live="true"][data-signal-visible]');
    const planInk = planCard.locator('[data-shape="eclipse"] .studio-signal-ink');
    await planCard.getByText("Planning", { exact: true }).waitFor();
    assert.equal(await repeatingSignals(planning), 1);
    assert.equal(await animationName(planInk), "studio-inhale");
    const ambient = planning.locator(".bw-ambient");
    await ambient.waitFor();
    assert.equal(await ambient.getAttribute("aria-hidden"), "true");
    await planning.waitForFunction(() => document.querySelector(".bw-ambient")?.textContent.includes("▌"));
    const breath = await planInk.evaluate(async (el) => {
      const frame = () => [
        getComputedStyle(el).transform,
        el.parentElement.getBoundingClientRect().y,
      ];
      const start = frame();
      await new Promise((resolve) => setTimeout(resolve, 320));
      return [start, frame()];
    });
    assert.notEqual(breath[0][0], breath[1][0], "The emitter breathes in real time");
    assert.equal(breath[0][1], breath[1][1], "Its mount stays anchored");
    await planning.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await planning.locator('.mission-control[data-visible="false"]').waitFor();
    assert.equal(await planInk.evaluate((el) => getComputedStyle(el).animationPlayState), "paused");
    await planning.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await repeatingSignals(planning), 0);
    await ambient.getByText("Working…", { exact: true }).waitFor();
    await planning.close();

    // A second Studio viewer records the actual worker-driven sequence without
    // the test page's resize, reduced-motion and scroll manipulations.
    let recording;
    if (process.env.STUDIO_MOTION_DIR) {
      const viewport = { width: 520, height: 800 };
      recording = await browser.newPage({
        viewport,
        recordVideo: { dir: process.env.STUDIO_MOTION_DIR, size: viewport },
      });
      await recording.goto(previewStudioUrl);
      await recording.locator(".bw-now").getByText("Planning", { exact: true }).waitFor();
      await tick(2800);
    }
    stream({ type: "data-phase", data: { phase: "understand", ts: 2 } });
    stream({
      type: "data-tasks",
      data: { tasks: [{ id: "review", title: "Inspect the page", status: "running" }] },
    });
    stream({
      type: "tool-input-available",
      toolCallId: "read1",
      toolName: "read_file",
      input: { path: "index.html" },
    });
    await tick(1700);
    stream({ type: "data-ping" });
    page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    await page.goto(origin);
    await page
      .getByRole("status")
      .getByText("Understanding the request")
      .waitFor({ timeout: 10000 });
    await page.locator("output").filter({ hasText: "Background job recovery" }).waitFor();
    assert.equal(await repeatingSignals(page), 0, "Reduced motion disables every mark's breath");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    for (const width of [360, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.locator(".bw-now").count(), 1);
      await page.locator(".bw-now").getByText("Reading index.html").waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.getByText("Latest run activity", { exact: false }).click();
    await page
      .getByRole("list", { name: "Inspect the page" })
      .getByText(/index.html/)
      .waitFor();

    await page.goto(previewStudioUrl);
    await page.locator(".bw-now").getByText("Reading index.html").waitFor();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const liveCard = page.locator(".bw-now");
    const signal = liveCard.locator(".studio-signal");
    const ink = signal.locator(".studio-signal-ink");
    const headerInk = page.locator(".mission-control .studio-signal-ink");
    const preview = page.locator(".normal-preview-work-window");
    const previewInk = preview.locator(".studio-signal-ink");
    for (const width of [360, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await liveCard.scrollIntoViewIfNeeded();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const mark = await signal.boundingBox();
      const title = await liveCard.locator(".studio-signal-caption").boundingBox();
      assert.ok(mark && title && mark.x + mark.width <= title.x && title.x + title.width <= width);
    }
    await liveCard.scrollIntoViewIfNeeded();
    await liveCard.and(page.locator("[data-signal-visible]")).waitFor();
    await preview.getByText("Reading index.html", { exact: true }).waitFor();
    assert.equal(await signal.getAttribute("data-shape"), "page");
    assert.equal(await preview.locator(".studio-signal").getAttribute("data-shape"), "page");
    assert.equal(await animationName(ink), "studio-inhale");
    assert.equal(await animationName(headerInk), "none");
    assert.equal(await repeatingSignals(page), 1, "The visible Now surface owns the breath");
    const clockOrigin = (element) => element.evaluate((el) => el.getAnimations()[0]?.startTime);
    await page.waitForFunction(
      () => document.querySelector(".bw-now .studio-signal-ink")?.getAnimations()[0]?.startTime < 0,
    );
    const chatOrigin = await clockOrigin(ink);

    const scroller = page.locator(".workspace-scroll").filter({ has: liveCard });
    await scroller.evaluate((el) => {
      el.style.paddingTop = "1200px";
      el.scrollTop = 0;
    });
    await page.locator(".bw-now:not([data-signal-visible])").waitFor({ state: "attached" });
    assert.equal(await animationName(previewInk), "studio-inhale", "Visible preview takes over");
    await page.waitForFunction(
      () =>
        document.querySelector(".normal-preview-work-window .studio-signal-ink")?.getAnimations()[0]
          ?.startTime < 0,
    );
    assert.equal(
      await clockOrigin(previewInk),
      chatOrigin,
      "The handoff preserves the breath phase",
    );
    await preview.evaluate((el) => (el.style.display = "none"));
    await page
      .locator(".normal-preview-work-window:not([data-signal-visible])")
      .waitFor({ state: "attached" });
    assert.equal(
      await animationName(headerInk),
      "studio-inhale",
      "Header takes over outside both panes",
    );
    assert.equal(await repeatingSignals(page), 1);
    await preview.evaluate((el) => el.style.removeProperty("display"));
    await scroller.evaluate((el) => el.style.removeProperty("padding-top"));
    await liveCard.scrollIntoViewIfNeeded();
    await liveCard.and(page.locator("[data-signal-visible]")).waitFor();
    await preview.and(page.locator("[data-signal-visible]")).waitFor();
    const workspace = page.locator("[data-mission-workspace]");
    await workspace.evaluate((el) => el.setAttribute("data-normal-preview-full", ""));
    assert.equal(await animationName(previewInk), "studio-inhale");
    assert.equal(await repeatingSignals(page), 1, "Only the full-screen preview breathes");
    await workspace.evaluate((el) => el.removeAttribute("data-normal-preview-full"));
    assert.equal(await animationName(ink), "studio-inhale");
    assert.equal(await page.locator(".bw-now").count(), 1);
    assert.equal(await page.getByText(prompt, { exact: true }).count(), 1);
    const nowCard = await liveCard.elementHandle();
    const firstColumn = await signal.locator("i").first().elementHandle();
    const caption = liveCard.locator(".studio-signal-caption");
    const firstCaption = await caption.elementHandle();
    await page.getByText("Latest run activity", { exact: false }).click();
    if (process.env.STUDIO_SCREENSHOT)
      await page.screenshot({ path: process.env.STUDIO_SCREENSHOT });

    // An unchanged snapshot must leave the same drawing and caption on screen.
    await tick(1600);
    stream({ type: "data-ping" });
    await tick(200);
    assert.equal(await firstCaption.evaluate((el) => el.isConnected), true);
    await firstCaption.dispose();
    // Keep the expanded tool history and its Now caption visible together for the cue assertions.
    await page.setViewportSize({ width: 1280, height: 1360 });
    await liveCard.scrollIntoViewIfNeeded();
    await liveCard.and(page.locator("[data-signal-visible]")).waitFor();

    await liveCard.evaluate((el) => {
      window.captionCues = [];
      el.addEventListener("animationstart", (event) => {
        if (event.animationName === "studio-caption-light")
          window.captionCues.push(event.target.textContent);
      });
    });
    const signals = [
      {
        id: "write1",
        tool: "write_file",
        phase: "build",
        label: "Writing index.html",
        shape: "edit",
        input: { path: "index.html" },
      },
      {
        id: "cmd1",
        tool: "run_command",
        phase: "command",
        label: "Running a command",
        shape: "terminal",
        input: {},
      },
      {
        id: "check1",
        tool: "run_checks",
        phase: "verify",
        label: "Checking project files",
        shape: "inspect",
        input: {},
      },
    ];
    let previous = "read1";
    for (const next of signals) {
      // Observe the transition as Chromium actually paints it.
      await ink.evaluate((el) => {
        window.columnTransitions = 0;
        const observe = (e) => {
          if (e.propertyName === "box-shadow") window.columnTransitions++;
        };
        el.addEventListener("transitionrun", observe, { once: true });
      });
      stream({ type: "tool-output-available", toolCallId: previous, output: { ok: true } });
      stream({ type: "data-phase", data: { phase: next.phase, ts: Date.now() } });
      stream({
        type: "tool-input-available",
        toolCallId: next.id,
        toolName: next.tool,
        input: next.input,
      });
      await tick(1600);
      stream({ type: "data-ping" });
      await caption.filter({ hasText: next.label }).waitFor();
      await preview.getByText(next.label, { exact: true }).waitFor();
      assert.equal(await signal.getAttribute("data-shape"), next.shape);
      assert.equal(await preview.locator(".studio-signal").getAttribute("data-shape"), next.shape);
      await page.waitForFunction(() => window.columnTransitions > 0);
      assert.equal(
        await firstColumn.evaluate((el) => el.isConnected),
        true,
        "The display rewrites in place",
      );
      assert.equal(await repeatingSignals(page), 1);
      previous = next.id;
    }
    await page.waitForFunction(() => window.captionCues.includes("Checking project files"));
    assert.deepEqual(
      await page.evaluate(() => window.captionCues),
      signals.map((step) => step.label),
    );
    await firstColumn.dispose();
    await page.setViewportSize({ width: 1280, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await animationName(caption), "none");
    assert.equal(await repeatingSignals(page), 0);
    assert.equal(
      await signal
        .locator("i")
        .first()
        .evaluate((el) => getComputedStyle(el).transitionProperty),
      "none",
    );
    assert.equal(
      await liveCard.getByText("Checking project files", { exact: true }).isVisible(),
      true,
    );
    await page.emulateMedia({ reducedMotion: "no-preference" });
    stream({ type: "tool-output-available", toolCallId: "check1", output: { ok: true } });
    stream({
      type: "data-tasks",
      data: { tasks: [{ id: "review", title: "Inspect the page", status: "done" }] },
    });
    release();
    assert.equal((await delivery).status, 204);
    assert.equal(run.status, exhaustRepairs || missingReply ? "failed" : "completed");
    assert.equal(run.progress.failedChecks, exhaustRepairs ? 3 : 1);
    if (!exhaustRepairs && !missingReply) {
      assert.equal(run.progress.finalMessageId, replyId);
      const verified = page.frameLocator('iframe[title="Verified fixture preview"]');
      await verified
        .getByRole("button", { name: "Pack order", exact: true })
        .click({ timeout: 12000 });
      await verified
        .getByRole("button", { name: "Packed", exact: true })
        .waitFor({ timeout: 6000 });
      assert.equal(await page.locator(".normal-preview-work").count(), 0);
    }
    assert.deepEqual(ledger, {
      reserve: 1,
      settle: exhaustRepairs || missingReply ? 0 : 1,
      refund: exhaustRepairs || missingReply ? 1 : 0,
    });
    const expectedOutcome = exhaustRepairs || missingReply ? "failed" : "completed";
    await page
      .locator(
        `.mission-control[data-motion="${expectedOutcome}"] [data-shape="${expectedOutcome === "completed" ? "check" : "cross"}"]`,
      )
      .waitFor();
    await page.locator(`.bw-now[data-outcome="${expectedOutcome}"]`).waitFor();
    assert.equal(
      await nowCard.evaluate((el) => el.isConnected),
      true,
      "Completion keeps the Now card in place",
    );
    assert.equal(await page.getByRole("list", { name: "Execution events" }).isVisible(), true);
    await nowCard.dispose();
    assert.equal(await repeatingSignals(page), 0, "A settled run has no repeating motion");
    assert.equal(
      await signal.getAttribute("data-shape"),
      expectedOutcome === "completed" ? "check" : "cross",
    );
    if (recording) {
      await recording.locator(`.bw-now[data-outcome="${expectedOutcome}"]`).waitFor();
      await tick(700);
      const video = recording.video();
      await recording.close();
      await video.saveAs(path.join(process.env.STUDIO_MOTION_DIR, "studio-motion.webm"));
      await video.delete();
    }
    await page.close();
    page = await browser.newPage();
    await page.goto(origin);
    await page
      .getByRole("status")
      .getByText(exhaustRepairs || missingReply ? "Failed" : "Completed", { exact: true })
      .waitFor();
    assert.equal(requests.filter((s) => s === "POST /api/agent-background").length, 1);
    assert.equal(requests.filter((s) => s.endsWith("/api/agent-handoff")).length, 0);
    if (process.env.NORMAL_AGENT_LIVE_SNAPSHOTS === "1")
      assert.ok(subscriptions > 0, "Studio subscribed to committed run snapshots");
    if (expectedOutcome === "completed") {
      // Restore a saved plan awaiting the owner's decision from a fixture snapshot.
      await page.route("**/api/agent-background?projectId=fixture", (route) =>
        route.fulfill({
          json: { runs: [{ ...run, progress: { ...run.progress, awaitingApproval: true } }] },
        }),
      );
      await page.goto(origin + "?studio");
      await page.locator(".bw-now").getByText("Awaiting approval", { exact: true }).waitFor();
      assert.equal(
        await page.locator(".bw-now .studio-signal").getAttribute("data-shape"),
        "pause",
      );
      assert.equal(await repeatingSignals(page), 0);
    }
    console.log(
      `Chromium passed: submit, reattach, plan, read, edit, command, check, settle as ${run.status}, reopen. One live signal, synchronised handoff, reduced motion, 360/390/1280 px.`,
    );
  }
  async function pageAlreadyFailed() {
    const failedPage = await browser.newPage();
    await failedPage.goto(origin + "?studio");
    await failedPage.getByText(/provider and available balance/).waitFor();
    assert.equal(await failedPage.getByText(prompt, { exact: true }).count(), 1);
    assert.equal(await failedPage.locator(".bw-now-tag").count(), 0);
    await failedPage
      .locator('.mission-control[data-motion="failed"] [data-shape="cross"]')
      .waitFor();
    assert.equal(await repeatingSignals(failedPage), 0, "A failed run stops breathing");
  }
} finally {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
  rmSync(tmp, { recursive: true, force: true });
}
