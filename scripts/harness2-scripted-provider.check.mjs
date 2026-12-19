import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { once } from "node:events";
import assert from "node:assert/strict";
import { makeLocalPilotProfile } from "./harness2-local-profile.mjs";

// Integration smoke only. No production inputs, real model, or remote endpoint.
const model = "harness2-scripted-fixture";
const prompt = "Harness2 synthetic prompt: report a demo title";
const fixture = "Workshop demo";
const maxBytes = 4096;
const maxCalls = 3;
const toolCall = {
  id: "fixture-call",
  type: "function",
  function: { name: "record_title", arguments: JSON.stringify({ title: fixture }) },
};
const replies = [
  {
    choices: [
      { index: 0, delta: { role: "assistant", tool_calls: [toolCall] }, finish_reason: null },
    ],
  },
  { choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] },
];

function proveLoopbackOnly() {
  const interfaces = Object.values(networkInterfaces()).flat();
  assert.ok(interfaces.length > 0, "Expected an active loopback for the fixture");
  assert.ok(
    interfaces.every((address) => address?.internal),
    "Non-loopback network present",
  );
}

function startScriptedProvider() {
  let calls = 0;
  return createServer(async (req, res) => {
    if (req.method !== "POST" || req.url !== "/v1/chat/completions") {
      res.writeHead(404).end();
      return;
    }
    if (++calls > maxCalls) {
      res.writeHead(429).end();
      return;
    }
    let size = 0;
    let raw = "";
    req.setEncoding("utf8");
    try {
      for await (const chunk of req) {
        size += Buffer.byteLength(chunk);
        if (size > maxBytes) {
          req.destroy();
          return;
        }
        raw += chunk;
      }
      const input = JSON.parse(raw);
      if (
        input?.model !== model ||
        input.stream !== true ||
        !Array.isArray(input.messages) ||
        input.messages.length !== 1 ||
        input.messages[0]?.role !== "user" ||
        input.messages[0]?.content !== prompt
      ) {
        res.writeHead(400).end();
        return;
      }
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      for (const chunk of replies) res.write("data: " + JSON.stringify(chunk) + "\n\n");
      res.end("data: [DONE]\n\n");
    } catch {
      if (!res.headersSent && !res.destroyed) res.writeHead(400).end();
    }
  });
}

proveLoopbackOnly();
const server = startScriptedProvider();
server.requestTimeout = 5000;
server.listen(0, "127.0.0.1");
await once(server, "listening");
try {
  // App and database ports are placeholders only; this check does not start
  // or test those services. Pick distinct values even if the OS chose one.
  const providerPort = server.address().port;
  const ports = [3000, 54321, 3100].filter((port) => port !== providerPort);
  const limits = { attempts: maxCalls, elapsedMs: 10_000, totalTokens: 1000 };
  const profile = makeLocalPilotProfile({
    mode: "scripted-local",
    appOrigin: "http://127.0.0.1:" + ports[0],
    databaseOrigin: "http://127.0.0.1:" + ports[1],
    providerOrigin: "http://127.0.0.1:" + providerPort,
    limits,
  });
  const endpoint = profile.endpointEnv.OMNIROUTE_BASE_URL + "/chat/completions";
  const call = (chosenModel) =>
    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: chosenModel,
        stream: true,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(2000),
    });
  const ok = await call(model);
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get("content-type"), /^text\/event-stream/);
  const wire = await ok.text();
  assert.match(wire, /data: \[DONE\]\n\n$/);
  const chunks = wire.split("\n\n").filter((part) => part.startsWith("data: {"));
  assert.equal(chunks.length, 2);
  const first = JSON.parse(chunks[0].slice(6));
  assert.deepEqual(first.choices[0].delta.tool_calls, [toolCall]);
  assert.equal(JSON.parse(chunks[1].slice(6)).choices[0].finish_reason, "tool_calls");
  assert.equal((await call("not-the-fixed-model")).status, 400);
  assert.equal((await call(model)).status, 200);
  assert.equal((await call(model)).status, 429);
  console.log("Loopback-only scripted provider: SSE fixtures, model and request cap verified.");
} finally {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
}
