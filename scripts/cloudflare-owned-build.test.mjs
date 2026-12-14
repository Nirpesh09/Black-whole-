import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSettings, workerConfig } from "./cloudflare-owned-build.mjs";

const valid = {
  BW_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
  WRANGLER_CI_OVERRIDE_NAME: "blackwhole-app",
};
test("uses the same owned URL and public key for browser and Worker", () => {
  const { bindings, buildEnv } = buildSettings(valid);
  assert.equal(bindings.BW_SUPABASE_ONLY, "1");
  assert.equal(buildEnv.VITE_SUPABASE_URL, bindings.BW_SUPABASE_URL);
  assert.equal(buildEnv.VITE_SUPABASE_PUBLISHABLE_KEY, bindings.BW_SUPABASE_PUBLISHABLE_KEY);
});
test("refuses missing or conflicting keys and projects", () => {
  assert.throws(() => buildSettings({}));
  assert.throws(() => buildSettings({ ...valid, VITE_SUPABASE_URL: "https://wrong.supabase.co" }));
  assert.throws(() => buildSettings({ ...valid, SUPABASE_ANON_KEY: "wrong" }));
  assert.throws(() => buildSettings({ ...valid, VITE_TEST: "sb_secret_fixture" }));
  assert.throws(() =>
    buildSettings({ ...valid, BW_SUPABASE_SERVICE_ROLE_KEY: "sb_secret_fixture" }),
  );
  assert.throws(() => buildSettings({ ...valid, WRANGLER_CI_OVERRIDE_NAME: "bw-sites" }));
});
test("does not inherit a generated name or expose unverified traffic", () => {
  const { bindings } = buildSettings(valid);
  const c = workerConfig(
    {
      name: "bw-sites",
      main: "index.mjs",
      routes: ["*"],
      workers_dev: true,
      preview_urls: true,
      assets: { directory: "../public" },
      compatibility_flags: ["nodejs_compat"],
      no_bundle: true,
      rules: [{ type: "ESModule", globs: ["**/*.mjs", "**/*.js"] }],
    },
    bindings,
  );
  assert.equal(c.no_bundle, true);
  assert.deepEqual(c.rules, [{ type: "ESModule", globs: ["**/*.mjs", "**/*.js"] }]);
  assert.throws(() => workerConfig({ ...c, no_bundle: false }, bindings));
  assert.deepEqual(
    [c.name, c.routes, c.workers_dev, c.preview_urls],
    ["blackwhole-app", [], false, false],
  );
});
