// From the repository root, run npm run build and then
// CHROME_PATH=/path/to/chromium node scripts/verify-account-flows.mjs
// The production UI, routing, storage and Supabase client run in mobile Chromium.
// The local server serves documents. The network, accounts and provider replies are fixtures.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const assets = path.resolve(".output/public");
// Use the compiled TanStack registry to match generated server-function ids by name.
const dir = ".output/server/_ssr/";
const rpcMap = {};
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".mjs"))) {
  for (const m of fs
    .readFileSync(dir + file, "utf8")
    .matchAll(/createServerRpc\(\{\s*id: "([^"]+)",\s*name: "([^"]+)"/g))
    rpcMap[m[1]] = m[2];
}
// Isolate the server entry from deployed project configuration. No real keys are needed.
for (const key of Object.keys(process.env))
  if (key.startsWith("BW_SUPABASE_") || key === "BW_SERVICE_ROLE_KEY") delete process.env[key];
process.env.SUPABASE_URL = "https://bwlocal.supabase.co";
process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_localtest";
process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_offline_fixture";
globalThis.fetch = async () =>
  new Response("[]", { headers: { "Content-Type": "application/json" } });
const entry = fs
  .readFileSync(".output/server/index.mjs", "utf8")
  .match(/lazyService\(\(\) => import\("([^"]+)"/)[1];
const app = (await import(pathToFileURL(path.resolve(".output/server/", entry)))).default;
const origin = "https://blackwhole.online";
const hit = async (url, method = "GET", accept = "text/html") => {
  const r = await app.fetch(
    new Request(url, {
      method,
      headers: { accept, ...(method !== "GET" ? { "Content-Type": "application/json" } : {}) },
      body: method === "GET" ? undefined : "{}",
    }),
  );
  return {
    headers: r.headers.get("location") ? { location: r.headers.get("location") } : {},
    status: r.status,
    contentType: r.headers.get("content-type") || "text/plain",
    body: await r.text(),
  };
};
// Catch production builds that substitute a stale build-time project for runtime settings.
const cfg = JSON.parse(
  (await hit(origin + "/api/supabase-config", "GET", "application/json")).body,
);
assert.equal(cfg.data?.url, process.env.SUPABASE_URL);
assert.equal(
  cfg.data?.key === process.env.SUPABASE_PUBLISHABLE_KEY,
  true,
  "Server did not adopt the runtime publishable key.",
);
const launch = () =>
  chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
async function setup(browser, opts = {}) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const base64 = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");
  const id = "10000000-0000-4000-8000-000000000001",
    user = {
      id,
      email: "tester@example.invalid",
      role: "authenticated",
      app_metadata: { provider: "email" },
      user_metadata: { display_name: "QA Example" },
      aud: "authenticated",
      created_at: new Date().toISOString(),
      factors: opts.mfa ? [{ id: "fixture-totp", factor_type: "totp", status: "verified" }] : [],
    };
  const token = (aal = "aal1", e = exp) =>
    base64({ alg: "HS256", typ: "JWT" }) +
    "." +
    base64({ sub: id, email: user.email, aud: user.aud, exp: e, aal, role: user.role }) +
    ".YWJjZA";
  const session = {
    user,
    access_token: token(),
    refresh_token: "fixture-refresh",
    expires_at: exp,
    expires_in: 3600,
    token_type: "bearer",
  };
  const info = {
    calls: [],
    errors: [],
    routes: [],
    complete: opts.complete !== false,
    profileError: !!opts.profileError,
    saveFails: opts.saveFails ?? 0,
  };
  const initial = opts.expired
    ? { ...session, access_token: token("aal1", exp - 3850), expires_at: exp - 3850 }
    : session;
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    storageState: {
      cookies: [],
      origins: opts.signed
        ? [
            {
              origin: "https://" + (opts.host || "blackwhole.online"),
              localStorage: [{ name: "sb-runtime-auth-token", value: JSON.stringify(initial) }],
            },
          ]
        : [],
    },
  });
  await context.addInitScript(() => {
    try {
      localStorage.setItem("warp_cookie_consent", "rejected");
    } catch {}
    window.flashes = [];
    function frame() {
      if (
        location.pathname === "/" &&
        document.querySelector("[data-bw-entry]") &&
        getComputedStyle(document.querySelector("[data-bw-entry]")).visibility === "visible"
      )
        window.flashes.push(location.pathname);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  // Fulfil every browser request locally, including when a new tab opens.
  await context.routeWebSocket("**/*", () => {});
  await context.route("**/*", async (route) => {
    try {
      const req = route.request(),
        url = new URL(req.url()),
        u = url.pathname;
      const json = (value, status = 200) =>
        route.fulfill({
          json: value,
          status,
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "*",
            "access-control-allow-methods": "*",
          },
        });
      if (req.method() === "OPTIONS") return json({});
      if (url.hostname === "runtime.supabase.co") {
        info.calls.push(u);
        if (u === "/auth/v1/user") return json(user);
        if (u === "/auth/v1/token") return json(session);
        if (u.includes("/challenge")) return json({ id: "fake-challenge" });
        if (u.includes("/verify")) return json({ ...session, access_token: token("aal2") });
        if (u === "/rest/v1/profiles") {
          if (info.profileError) return json({ message: "offline" }, 400);
          const profile = {
            id,
            display_name: "QA Example",
            onboarding_completed_at: info.complete ? new Date().toISOString() : null,
          };
          return json(req.headers().accept?.includes("object") ? profile : [profile]);
        }
        return json([]);
      }
      if (
        !["blackwhole.online", "www.blackwhole.online", "app.blackwhole.online"].includes(
          url.hostname,
        )
      )
        return route.abort();
      if (u.startsWith("/assets/")) {
        const file = path.join(assets, u);
        if (fs.existsSync(file)) return route.fulfill({ path: file });
        info.errors.push("missing " + u);
        return route.abort();
      }
      if (u === "/api/supabase-config") {
        info.calls.push(u);
        if (opts.delay) await new Promise((r) => setTimeout(r, opts.delay));
        return json({
          ok: true,
          data: {
            url: "https://runtime.supabase.co",
            key: "sb_publishable_fixture",
            configured: true,
          },
        });
      }
      if (u.includes("_serverFn") || u.includes("_serverfn") || rpcMap[u.split("/").pop()]) {
        const action = rpcMap[u.split("/").pop()] || u.slice(0, 20);
        info.calls.push(action);
        const claims = {
          id,
          userId: id,
          isOwner: false,
          profile: { id, display_name: "QA Example", plan: "free" },
          credits: { balance: 25 },
          identity: null,
        };
        let result =
          {
            listSavedFacts: [],
            getSessionActivity: [],
            listProjectFiles: [],
            getAgentConnections: {
              github: { connected: false },
              stripe: false,
              notion: false,
              linear: false,
              integrations: {},
              telegram: { connected: false },
            },
            getMyModeration: { status: "active", reason: null, suspended_until: null },
            searchProfiles: [],
            getModelRuns: { runs: [], tableReady: true },
            getSiteConsole: {
              project: { name: "Example", published: false },
              settings: { subdomain: "offline", access: "public" },
              files: {},
              submissions: [],
              versions: [],
              liveUrl: "",
            },
            getProject: { id: "offline-fixture", name: "Example", user_id: id },
            getMe: claims,
            ensureUserSetup: claims,
            listProjects: [],
            getTemplateUsageCounts: {},
            getGameAccess: { allowed: false, plan: "free", isOwner: false },
            getReferralInfo: { code: "abc" },
            getFableStatus: {},
            getPremiumStatus: { isPro: false },
            getSplash: { splash: null },
            syncBadges: { awarded: [] },
            checkBanStatus: { banned: false },
            hasVerifiedSession: { verified: true },
            checkSiteGate: { verified: true },
            getSiteGateConfig: { enabled: false },
            signInSecure: {
              ok: true,
              accessToken: session.access_token,
              refreshToken: session.refresh_token,
            },
            signUpSecure: { ok: true, needsEmailConfirm: true },
            verifyEmailSecure: {
              ok: true,
              accessToken: session.access_token,
              refreshToken: session.refresh_token,
            },
            completeOnboarding: { ok: true },
            ensureAgent: { id: "test-agent", name: "Example" },
            listThreads: [],
          }[action] ?? {};
        if (action === "completeOnboarding") {
          if (req.headers().authorization !== "Bearer " + session.access_token)
            info.errors.push("incorrect save credentials");
          if (info.saveFails-- > 0) return route.fulfill({ status: 503, body: "offline" });
          info.complete = true;
        }
        return json({ result, context: {} });
      }
      if (req.resourceType() === "document") return route.fulfill(await hit(req.url()));
      if (u.startsWith("/api/agent-durable")) {
        info.calls.push(u);
        if (req.headers().authorization !== "Bearer " + session.access_token)
          info.errors.push("missing run credentials");
        if (u.endsWith("-stream")) {
          if (url.searchParams.get("after") !== "1") info.errors.push("wrong stream cursor");
          info.finished = true;
          const event = {
            seq: 2,
            type: "tool_result",
            payload: { text: "Fixture step completed" },
          };
          return route.fulfill({
            contentType: "text/event-stream",
            body:
              "data: " +
              JSON.stringify(event) +
              '\n\nevent: done\ndata: {"status":"completed"}\n\n',
          });
        }
        const run = {
          id: "fixture-run",
          goal: "Test a restored run",
          status: info.finished ? "completed" : "running",
          step_count: 1,
          max_steps: 3,
          tokens_used: 3,
          max_tokens_budget: 100,
        };
        return json({
          ok: true,
          runs: [run],
          run,
          events: [{ seq: 1, type: "plan", payload: { text: "Recorded first step" } }],
        });
      }
      if (u.startsWith("/api/")) {
        info.calls.push(u);
        return json({ ok: true, data: {}, runs: [] });
      }
      if (fs.existsSync(path.join(assets, u)) && fs.statSync(path.join(assets, u)).isFile())
        return route.fulfill({ path: path.join(assets, u) });
      return route.fulfill({ status: 204 });
    } catch (e) {
      if (!String(e).includes("closed")) info.errors.push("interception " + e.message.slice(0, 90));
      await route.abort().catch(() => {});
    }
  });
  const newPage = async () => {
    const page = await context.newPage();
    page.setDefaultTimeout(15000);

    page.on("pageerror", (e) => info.errors.push("page " + e.message.slice(0, 155)));
    page.on("framenavigated", (f) => {
      if (f === page.mainFrame()) info.routes.push(f.url().replace(origin, ""));
    });
    return page;
  };
  return { context, info, newPage };
}

const browser = await launch();
const scenarios = [
  ["return", { signed: true, delay: 420 }, "/"],
  ["refresh", { signed: true, expired: true }, "/"],
  [
    "other origin",
    { signed: true, host: "app.blackwhole.online" },
    "https://app.blackwhole.online/dashboard",
  ],
  ["new email", { complete: false, saveFails: 1 }, "/auth"],
  ["existing email", {}, "/auth?redirect=%2Fprojects"],
  ["email link", {}, "/auth?verify=123456&email=tester%40example.invalid"],
  ["MFA", { mfa: true }, "/auth"],
  ["profile failure", { signed: true, profileError: true }, "/dashboard"],
  ["completed setup", { signed: true }, "/onboarding"],
  ["signed out", {}, "/dashboard"],
  ["logout", { signed: true }, "/dashboard"],
  ["cancel MFA", { signed: true, mfa: true }, "/dashboard"],
  ["recovery", { delay: 550 }, "/reset-password#token_hash=offline-fixture&type=recovery"],
  ["agent history", { signed: true }, "/agent/runs"],
  ["leading zero code", {}, "/auth?verify=012345&email=tester%40example.invalid"],
];
let failed = 0;
async function run([name, opts, path]) {
  const { context, info, newPage } = await setup(browser, opts);
  let page = await newPage();
  try {
    await page.goto(new URL(path, origin).href, { waitUntil: "domcontentloaded" });
    if (name === "logout") {
      await page.getByRole("button", { name: "Toggle sidebar", exact: true }).click();
      const account = page.getByRole("button", { name: "Account menu" }).first();
      await account.click();
      await page.getByRole("button", { name: "Sign out", exact: true }).click();
      await page.getByPlaceholder("Email", { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem("sb-runtime-auth-token")), null);
      await page.close();
      page = await newPage();
      await page.goto(origin + "/dashboard");
      await page.waitForURL((url) => url.pathname === "/auth");
    } else if (name === "cancel MFA") {
      await page.getByRole("button", { name: "Back to sign in" }).click();
      await page.getByPlaceholder("Email", { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem("sb-runtime-auth-token")), null);
    } else if (name === "recovery") {
      await page.locator("input[type=password]").first().waitFor();
      assert.ok(info.calls.includes("/auth/v1/verify"));
    } else if (name === "agent history") {
      await page.getByRole("button", { name: /Test a restored run/ }).click();
      await page.getByText("Fixture step completed", { exact: true }).waitFor();
      assert.ok(info.finished);
    } else if (name === "signed out") {
      await page.getByPlaceholder("Email", { exact: true }).waitFor();
      assert.equal(new URL(page.url()).pathname, "/auth");
    } else if (name === "profile failure") {
      await page.getByText("We couldn’t load your account").waitFor();
      info.profileError = false;
      await page.getByRole("button", { name: "Try again" }).click();
    } else if (["existing email", "new email", "MFA"].includes(name)) {
      if (name !== "new email") await page.getByText("Already have an account? Sign in").click();
      await page.getByPlaceholder("Email", { exact: true }).fill("tester@example.invalid");
      await page.getByRole("button", { name: "Continue with email" }).click();
      await page.getByPlaceholder("Password", { exact: true }).fill("FixturePass!2026");
      await page.getByPlaceholder("Password", { exact: true }).press("Enter");
      if (name === "new email") {
        await page.getByPlaceholder("Confirm Password", { exact: true }).fill("FixturePass!2026");
        await page.getByRole("button", { name: "Finish sign-up" }).click();
      }
      if (name !== "existing email") {
        await page.getByLabel("Verification code").pressSequentially("123456");
        assert.equal(await page.getByLabel("Verification code").inputValue(), "123456");
        await page.getByRole("button", { name: "Verify", exact: true }).click();
      }
      if (name === "new email") {
        await page.getByLabel("Your name").fill("QA Tester");
        await page.getByLabel("Age", { exact: true }).fill("24");
        await page.getByLabel("Address", { exact: true }).fill("Example Street");
        await page.getByLabel("City", { exact: true }).fill("Example");
        await page.getByRole("button", { name: "Start building" }).click();
        await page.getByText(/Your answers are still here/).waitFor();
        assert.equal(await page.getByLabel("Your name").inputValue(), "QA Tester");
        await page.getByRole("button", { name: "Start building" }).click();
      }
    }
    if (!["signed out", "agent history", "recovery", "cancel MFA", "logout"].includes(name)) {
      const expected = name === "existing email" ? "/projects" : "/dashboard";
      await page.waitForURL((url) => url.pathname === expected);
      await page.waitForFunction(
        () => !document.querySelector("[data-bw-entry]") && document.body.innerText.length > 35,
      );
      if (name === "other origin" || name === "new email") {
        await page.close();
        page = await newPage();
        await page.goto(origin, { waitUntil: "domcontentloaded" });
        await page.waitForURL((url) => url.pathname === "/dashboard");
      }
      await page.waitForFunction(
        () => !document.querySelector("[data-bw-entry]") && document.body.innerText.length > 35,
      );
      if (expected === "/dashboard")
        await page.getByText("What will you build today?", { exact: true }).first().waitFor();
      // Allow any late auth callback or outgoing page animation to settle.
      await page.waitForTimeout(460);
      if (
        name === "return" ||
        name === "refresh" ||
        name === "other origin" ||
        name === "new email"
      )
        assert.deepEqual(await page.evaluate(() => window.flashes), []);
      assert.equal(new URL(page.url()).pathname, expected);
      assert.ok(
        !/couldn’t load|something went wrong|this page didn.t load/i.test(
          await page.locator("body").innerText(),
        ),
      );
    }
    assert.equal(info.errors.length, 0, JSON.stringify(info.errors.slice(0, 3)));
    console.log("PASS", name);
  } catch (e) {
    failed++;
    console.error(
      "FAIL",
      name,
      e.message.slice(0, 700),
      info.routes.slice(0, 10),
      info.errors.slice(0, 3),
    );
  } finally {
    await context.close();
  }
}
for (let i = 0; i < scenarios.length; i += 2) await Promise.all(scenarios.slice(i, i + 2).map(run));
await browser.close();
process.exitCode = failed ? 1 : 0;
