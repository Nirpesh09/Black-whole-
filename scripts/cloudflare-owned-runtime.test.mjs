import { test } from "node:test";
import assert from "node:assert/strict";
import {
  configuredSupabasePair,
  configuredServiceRoleKey,
  resolveSupabaseEndpoint,
  resolveSupabaseEndpointSync,
} from "../src/lib/supabase-endpoint.server.ts";
const owned = "https://jmzinowvcsffqcqycsuw.supabase.co";
const legacy = "https://legacy.invalid";
process.env.SUPABASE_URL = legacy;
process.env.SUPABASE_PUBLISHABLE_KEY = "legacy-fixture";
process.env.SUPABASE_SERVICE_ROLE_KEY = "legacy-admin-fixture";
process.env.BW_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_fixture";
process.env.BW_SUPABASE_SERVICE_ROLE_KEY = "sb_secret_fixture";
const requests = [];
globalThis.fetch = async (url) => {
  requests.push(url);
  return new Response(null, { status: 503 });
};
test("strict missing or incorrect URL does not use managed credentials or make requests", async () => {
  process.env.BW_SUPABASE_ONLY = "1";
  for (const target of ["", legacy]) {
    process.env.BW_SUPABASE_URL = target;
    assert.deepEqual(configuredSupabasePair(), { url: "", key: "", own: true });
    assert.deepEqual(resolveSupabaseEndpointSync(), { url: "", key: "" });
    assert.equal(configuredServiceRoleKey(), "");
    assert.equal((await resolveSupabaseEndpoint()).verified, false);
  }
  assert.deepEqual(requests, []);
});
test("strict owned URL is the only endpoint probed, even if offline", async () => {
  process.env.BW_SUPABASE_URL = owned;
  assert.equal(configuredServiceRoleKey(), "sb_secret_fixture");
  const result = await resolveSupabaseEndpoint();
  assert.equal(result.url, owned);
  assert.equal(result.verified, false);
  assert.deepEqual(requests, [owned + "/auth/v1/settings"]);
});
test("ordinary builds not opted into migration are unchanged", () => {
  delete process.env.BW_SUPABASE_ONLY;
  delete process.env.BW_SUPABASE_URL;
  assert.equal(configuredSupabasePair().url, legacy);
  assert.equal(configuredServiceRoleKey(), "legacy-admin-fixture");
});
