// Node 22+; run only against the owner's authorized gateway.
// No external model credentials needed by this script. Requires a preconfigured
// free-only combo; does not establish pricing or prove application E2E.
import assert from "node:assert/strict";

const base = new URL(process.env.OMNIROUTE_BASE_URL || "");
const key = process.env.OMNIROUTE_GATEWAY_KEY;
const model = process.env.OMNIROUTE_FREE_COMBO;
assert.equal(base.protocol, "https:", "HTTPS required");
assert.equal(base.pathname.replace(/\/+$/, ""), "/v1", "Expected /v1 endpoint");
assert(!base.username && !base.password && !base.search && !base.hash, "Invalid endpoint");
assert(key && model && model.toLowerCase() !== "auto", "Explicit restricted combo and key required");
const root = base.href.replace(/\/+$/, "");
const auth = { authorization: "Bearer " + key };
const request = (url, init = {}) =>
  fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(120000) });

async function check(label, work) {
  try {
    await work();
    console.log("PASS " + label);
  } catch {
    // Do not print provider response bodies or credentials.
    console.error("FAIL " + label);
    process.exitCode = 1;
  }
}

await check("anonymous access denied", async () => {
  const res = await request(root + "/models");
  assert([401, 403].includes(res.status));
  await res.body?.cancel();
});
await check("authenticated models endpoint", async () => {
  const res = await request(root + "/models", { headers: auth });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert(Array.isArray(body.data));
});
await check("public dashboard blocked", async () => {
  const res = await request(base.origin + "/");
  assert.equal(res.status, 404);
  await res.body?.cancel();
});

// Require explicit operator confirmation of the free-only policy before inference.
if (process.exitCode || process.env.OMNIROUTE_FREE_POLICY_VERIFIED !== "yes") {
  console.log("Inference skipped: authenticate and verify upstream free-only policy first.");
  process.exitCode = 1;
} else {
  await check("restricted combo streaming completion", async () => {
    const res = await request(root + "/chat/completions", {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: "Reply briefly with OK." }],
        stream: true,
        max_tokens: 16,
      }),
    });
    assert.equal(res.status, 200);
    assert(res.headers.get("content-type")?.includes("text/event-stream"));
    const body = await res.text();
    assert(body.includes("[DONE]"));
    assert(/"content"\s*:\s*"[^"]+"/.test(body));
  });
}
