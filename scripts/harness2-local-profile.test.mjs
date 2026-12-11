import assert from "node:assert/strict";
import { test } from "node:test";
import { makeLocalPilotProfile } from "./harness2-local-profile.mjs";

const settings = () => ({
  mode: "scripted-local",
  appOrigin: "http://127.0.0.1:3000",
  databaseOrigin: "http://127.0.0.1:54321",
  providerOrigin: "http://127.0.0.1:9090",
  limits: { attempts: 3, elapsedMs: 30_000, totalTokens: 10_000 },
});

test("complete profile pins all service URLs and emits no ambient keys", () => {
  const p = makeLocalPilotProfile({ ...settings(), env: { SECRET_EXAMPLE: "not-for-child" } });
  assert.equal(p.environment, "isolated-qa");
  assert.deepEqual(p.endpointEnv, {
    AGENT_WORKER_ORIGIN: "http://127.0.0.1:3000",
    BW_SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_URL: "http://127.0.0.1:54321",
    VITE_SUPABASE_URL: "http://127.0.0.1:54321",
    NORMAL_AGENT_INFERENCE: "omniroute",
    OMNIROUTE_FREE_COMBO: "harness2-scripted-fixture",
    OMNIROUTE_BASE_URL: "http://127.0.0.1:9090/v1",
  });
  assert.equal(Object.isFrozen(p.limits), true);
  assert.equal(Object.isFrozen(p.endpointEnv), true);
});

test("every dependency has to be configured; no fallback for absent values", () => {
  for (const key of ["appOrigin", "databaseOrigin", "providerOrigin"]) {
    const cfg = settings();
    delete cfg[key];
    assert.throws(() => makeLocalPilotProfile(cfg), /explicit IPv4 loopback/);
  }
  assert.throws(() => makeLocalPilotProfile({ ...settings(), mode: "live" }), /scripted/);
});

test("rejects external hosts, URL extras, and ambiguous or duplicate ports", () => {
  for (const url of [
    "https://example.invalid",
    "http://localhost:9090",
    "http://127.0.0.1:9090/?query=1",
    "http://127.0.0.1:9090/path",
    "http://127.0.0.1:070",
    "http://127.0.0.1:80",
    "http://127.0.0.1:9090#hash",
  ]) {
    assert.throws(
      () => makeLocalPilotProfile({ ...settings(), providerOrigin: url }),
      /origin|port/,
    );
  }
  assert.throws(
    () => makeLocalPilotProfile({ ...settings(), providerOrigin: settings().appOrigin }),
    /distinct/,
  );
});

test("rejects unbounded or excessive caps before creating a profile", () => {
  const cfg = settings();
  for (const [key, value] of [
    ["attempts", 4],
    ["elapsedMs", Infinity],
    ["totalTokens", 0],
  ]) {
    assert.throws(
      () => makeLocalPilotProfile({ ...cfg, limits: { ...cfg.limits, [key]: value } }),
      /Out-of-range/,
    );
  }
});
