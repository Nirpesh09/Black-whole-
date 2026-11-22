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
let run, job, delivery, server, browser, release, stream;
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
        userReceipt = row;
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
let userReceipt;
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
  const orbAnimations = (p) =>
    p
      .locator(".mission-orb")
      .evaluateAll(
        (orbs) =>
          orbs
            .flatMap((orb) => orb.getAnimations({ subtree: true }))
            .filter((animation) => animation.effect.getTiming().iterations === Infinity).length,
      );
  const animationName = (element) => element.evaluate((el) => getComputedStyle(el).animationName);
  await page.locator('.mission-control[data-motion="waiting"]').waitFor();
  const pendingPreview = page.locator('.normal-preview-work-window[data-active="false"]');
  await pendingPreview.getByText("Queued", { exact: true }).waitFor();
  assert.equal(await page.locator(".normal-preview-work-trace").count(), 0);
  assert.equal(await orbAnimations(page), 0, "The queued mark stays still");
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
  } else {
    for (let i = 0; !release && i < 100; i++) await tick(100);
    assert.ok(release, "worker reached the model stream");
    assert.equal((await callback()).status, 403);
    if (process.env.STUDIO_MOTION_DIR) {
      await tick(1600);
      stream({ type: "data-ping" });
      const motionPage = await browser.newPage({
        viewport: { width: 390, height: 844 },
        reducedMotion: "no-preference",
      });
      await motionPage.goto(origin + "?studio");
      const core = motionPage.locator('.mission-control[data-motion="plan"]');
      await core.waitFor();
      const light = core.locator(".mission-orb-light");
      assert.equal(await orbAnimations(motionPage), 1, "Only the light repeats");
      await motionPage.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, value: true });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await core.and(motionPage.locator('[data-visible="false"]')).waitFor();
      assert.equal(await light.evaluate((el) => getComputedStyle(el).animationPlayState), "paused");
      await motionPage.evaluate(() => {
        delete document.hidden;
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await core.and(motionPage.locator('[data-visible="true"]')).waitFor();
      const bounds = await core.locator(".mission-orb").boundingBox();
      const transforms = new Set();
      for (let frame = 0; frame < 60; frame++) {
        transforms.add(
          await light.evaluate((el, time) => {
            const [breath] = el.getAnimations();
            breath.pause();
            breath.currentTime = time;
            return getComputedStyle(el).transform;
          }, frame * 50),
        );
        await core.screenshot({
          path: path.join(
            process.env.STUDIO_MOTION_DIR,
            `frame-${String(frame).padStart(2, "0")}.png`,
          ),
        });
      }
      assert.ok(transforms.size > 3, "Planning core breathes in motion");
      assert.deepEqual(await core.locator(".mission-orb").boundingBox(), bounds);
      await motionPage.emulateMedia({ reducedMotion: "reduce" });
      assert.equal(await orbAnimations(motionPage), 0);
      assert.equal(await light.evaluate((el) => getComputedStyle(el).animationName), "none");
      await motionPage.close();
    }
    stream({ type: "data-phase", data: { phase: "verify", ts: 2 } });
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
    await page.getByRole("status").getByText("Verifying").waitFor({ timeout: 10000 });
    await page.locator("output").filter({ hasText: "Background job recovery" }).waitFor();
    assert.equal(await orbAnimations(page), 0, "Reduced motion disables every mark's breath");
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
    const liveLight = liveCard.locator(".mission-orb-light");
    const headerLight = page.locator(".mission-control .mission-orb-light");
    const trace = page.locator(".normal-preview-work-trace");

    await liveCard.scrollIntoViewIfNeeded();
    await page.locator('.bw-now[data-live-glow="true"]').waitFor();
    assert.equal(await animationName(liveLight), "mission-breathe");
    assert.equal(await animationName(headerLight), "none");
    assert.equal(await orbAnimations(page), 1, "A visible tool owns the single repeating breath");

    const scroller = page.locator(".workspace-scroll").filter({ has: liveCard });
    await scroller.evaluate((el) => {
      el.style.paddingTop = "1200px";
      el.scrollTop = 0;
    });
    await page.locator('.bw-now[data-live-glow="false"]').waitFor({ state: "attached" });
    assert.equal(await animationName(headerLight), "mission-breathe");
    assert.equal(await orbAnimations(page), 1, "The header picks up the breath out of view");
    await scroller.evaluate((el) => el.style.removeProperty("padding-top"));
    await liveCard.scrollIntoViewIfNeeded();
    await page.locator('.bw-now[data-live-glow="true"]').waitFor();
    assert.equal(await animationName(liveLight), "mission-breathe");
    const workspace = page.locator("[data-mission-workspace]");
    await workspace.evaluate((el) => el.setAttribute("data-normal-preview-full", ""));
    assert.equal(await orbAnimations(page), 0, "Full screen preview stops the covered chat glow");
    await workspace.evaluate((el) => el.removeAttribute("data-normal-preview-full"));
    const preview = page.locator('.normal-preview-work-window[data-active="true"]');
    await preview.getByText("Reading index.html", { exact: true }).waitFor();
    assert.equal(await animationName(trace), "normal-preview-trace");
    const readingTrace = await trace.elementHandle();
    assert.equal(await page.locator(".bw-now").count(), 1);
    assert.equal(await page.getByText(prompt, { exact: true }).count(), 1);
    await page.getByText("Latest run activity", { exact: false }).click();
    if (process.env.STUDIO_SCREENSHOT)
      await page.screenshot({ path: process.env.STUDIO_SCREENSHOT });
    const nowCard = await page.locator(".bw-now").elementHandle();
    const readLabel = await page.locator(".bw-now-action").elementHandle();
    stream({ type: "tool-output-available", toolCallId: "read1", output: { ok: true } });
    stream({
      type: "tool-input-available",
      toolCallId: "check1",
      toolName: "run_checks",
      input: {},
    });
    await tick(1700);
    stream({ type: "data-ping" });
    const checkLabel = page.locator(".bw-now-action").filter({ hasText: "Checking project files" });
    await checkLabel.waitFor();
    await preview.getByText("Checking project files", { exact: true }).waitFor({ timeout: 6000 });
    assert.equal(await readingTrace.evaluate((el) => el.isConnected), false);
    await readingTrace.dispose();
    assert.equal(await animationName(trace), "normal-preview-trace", "A new tool earns one trace");
    assert.equal(
      await nowCard.evaluate((el) => el.isConnected),
      true,
      "The Now card stays mounted",
    );
    assert.equal(
      await readLabel.evaluate((el) => el.isConnected),
      false,
      "Only the action changes",
    );
    assert.equal(
      await checkLabel.evaluate(
        (el) =>
          el.getAnimations().filter((animation) => animation.animationName === "bw-action-enter")
            .length,
      ),
      1,
      "The new action has a single entrance",
    );
    assert.equal(await orbAnimations(page), 1, "Changing tools does not add another breath");
    if (process.env.STUDIO_MOTION_DIR) {
      function framePath(prefix, frame) {
        return path.join(
          process.env.STUDIO_MOTION_DIR,
          `${prefix}-${String(frame).padStart(2, "0")}.png`,
        );
      }
      for (let frame = 0; frame < 16; frame++) {
        for (const [locator, file] of [
          [liveCard, "action"],
          [preview, "preview"],
        ]) {
          await locator.evaluate((el, time) => {
            for (const animation of el.getAnimations({ subtree: true })) {
              animation.pause();
              animation.currentTime = time;
            }
          }, frame * 50);
          await locator.screenshot({ path: framePath(file, frame) });
        }
      }
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await checkLabel.evaluate((el) => getComputedStyle(el).animationName), "none");
    assert.equal(await animationName(trace), "none", "The preview stays still with reduced motion");
    assert.equal(await orbAnimations(page), 0, "Reduced motion keeps the active tools still");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await readLabel.dispose();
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
      const pack = page
        .frameLocator('iframe[title="Verified fixture preview"]')
        .getByRole("button", { name: "Pack order" });
      await pack.click({ timeout: 12000 });
      await page.frameLocator("iframe").getByRole("button", { name: "Packed" }).waitFor();
      assert.equal(await page.locator(".normal-preview-work").count(), 0);
    }
    assert.deepEqual(ledger, {
      reserve: 1,
      settle: exhaustRepairs || missingReply ? 0 : 1,
      refund: exhaustRepairs || missingReply ? 1 : 0,
    });
    const expectedOutcome = exhaustRepairs || missingReply ? "failed" : "completed";
    await page
      .locator(`.mission-control[data-motion="${expectedOutcome}"] .mission-orb-outcome`)
      .waitFor();
    await page.locator(`.bw-now[data-outcome="${expectedOutcome}"]`).waitFor();
    assert.equal(
      await nowCard.evaluate((el) => el.isConnected),
      true,
      "Completion keeps the Now card in place",
    );
    assert.equal(await page.getByRole("list", { name: "Execution events" }).isVisible(), true);
    await nowCard.dispose();
    assert.equal(await orbAnimations(page), 0, "A settled run has no repeating motion");
    assert.equal(
      await animationName(page.locator(".bw-now .mission-orb-ring")),
      "mission-ring-settle",
    );
    assert.equal(await page.locator(".normal-preview-work-trace").count(), 0);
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
    console.log(
      `Chromium passed: submit, disconnect, reattach with skill and phase, disconnect, settle as ${run.status}, reopen. Single submission; reduced motion and 390px width passed.`,
    );
  }
  async function pageAlreadyFailed() {
    const failedPage = await browser.newPage();
    await failedPage.goto(origin + "?studio");
    await failedPage.getByText(/provider and available balance/).waitFor();
    assert.equal(await failedPage.getByText(prompt, { exact: true }).count(), 1);
    assert.equal(await failedPage.locator(".bw-now-tag").count(), 0);
    await failedPage
      .locator('.mission-control[data-motion="failed"] .mission-orb-outcome')
      .waitFor();
    assert.equal(await orbAnimations(failedPage), 0, "A failed run stops breathing");
  }
} finally {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
  rmSync(tmp, { recursive: true, force: true });
}
