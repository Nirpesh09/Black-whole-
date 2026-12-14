import assert from "node:assert/strict";
import { test } from "node:test";
import { privateQaGate } from "./cloudflare-private-qa-gate.mjs";
import { workerConfig } from "./cloudflare-owned-build.mjs";

const origin = "https://blackwhole-app.parulnirpesh.workers.dev";
const env = { BW_PRIVATE_QA_TOKEN: "a".repeat(43) };
const now = 1797243400;
const never = () => assert.fail("Unauthenticated request reached the app");
const submit = (key, source = origin) => {
  const body = new URLSearchParams({ key }).toString();
  return new Request(`${origin}/__blackwhole-qa/unlock`, {
    method: "POST",
    body,
    headers: {
      Origin: source,
      "Content-Type": "application/x-www-form-urlencoded",
      "Content-Length": String(body.length),
    },
  });
};

test("fails closed on no secret, wrong host, and assets without a session", async () => {
  assert.equal((await privateQaGate(new Request(origin), {}, never, now)).status, 404);
  assert.equal(
    (await privateQaGate(new Request("https://blackwhole.online"), env, never, now)).status,
    404,
  );
  assert.equal(
    (await privateQaGate(new Request(`${origin}/assets/test.js`), env, never, now)).status,
    401,
  );
});

test("rejects cross-origin and incorrect access keys", async () => {
  assert.equal(
    (await privateQaGate(submit(env.BW_PRIVATE_QA_TOKEN, "https://example.com"), env, never, now))
      .status,
    401,
  );
  assert.equal((await privateQaGate(submit("incorrect"), env, never, now)).status, 401);
});

test("correct access grants a short private session and denies expired sessions", async () => {
  const grant = await privateQaGate(submit(env.BW_PRIVATE_QA_TOKEN), env, never, now);
  assert.equal(grant.status, 303);
  const cookie = grant.headers.get("Set-Cookie");
  assert.match(cookie, /Secure; HttpOnly; SameSite=Strict/);
  assert.ok(!cookie.includes(env.BW_PRIVATE_QA_TOKEN));
  const req = new Request(`${origin}/assets/test.js`, {
    headers: { Cookie: cookie.split(";")[0] },
  });
  const ok = await privateQaGate(req, env, () => new Response("asset"), now + 20);
  assert.equal(ok.status, 200);
  assert.equal(await ok.text(), "asset");
  assert.equal(ok.headers.get("Cache-Control"), "private, no-store");
  assert.equal((await privateQaGate(req, env, never, now + 901)).status, 401);
});

test("QA packaging sends assets through the gate and adds no routes", () => {
  const generated = {
    main: "index.mjs",
    assets: { directory: "../public", binding: "ASSETS" },
    compatibility_flags: ["nodejs_compat"],
    no_bundle: true,
    rules: [{ type: "ESModule", globs: ["**/*.mjs"] }],
  };
  const qa = workerConfig(generated, {}, { privateQa: true });
  assert.equal(qa.main, "private-qa-entry.mjs");
  assert.equal(qa.assets.run_worker_first, true);
  assert.equal(qa.workers_dev, false);
  assert.equal(qa.preview_urls, false);
  assert.deepEqual(qa.routes, []);
  assert.equal(workerConfig(generated, {}).main, "index.mjs");
});

test("accepts a native same-origin form with an opaque Origin and no Content-Length", async () => {
  const native = new Request(`${origin}/__blackwhole-qa/unlock`, {
    method: "POST",
    body: new URLSearchParams({ key: env.BW_PRIVATE_QA_TOKEN }),
    headers: { Origin: "null", "Sec-Fetch-Site": "same-origin" },
  });
  assert.equal((await privateQaGate(native, env, never, now)).status, 303);
  const crossSite = new Request(`${origin}/__blackwhole-qa/unlock`, {
    method: "POST",
    body: new URLSearchParams({ key: env.BW_PRIVATE_QA_TOKEN }),
    headers: { Origin: "null", "Sec-Fetch-Site": "cross-site" },
  });
  assert.equal((await privateQaGate(crossSite, env, never, now)).status, 401);
});

test("bounds the request body even when its length header is unavailable", async () => {
  const req = new Request(`${origin}/__blackwhole-qa/unlock`, {
    method: "POST",
    body: new URLSearchParams({ key: env.BW_PRIVATE_QA_TOKEN, pad: "z".repeat(513) }),
    headers: { Origin: origin },
  });
  assert.equal((await privateQaGate(req, env, never, now)).status, 401);
});
