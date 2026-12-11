// Preflight for the disposable Harness² executor, not a production option.
// The supervisor still must isolate the process/network and supply its
// own generated fixture-only auth material after this preflight succeeds.
const MAX_LIMITS = Object.freeze({ attempts: 3, elapsedMs: 120_000, totalTokens: 25_000 });

function localOrigin(input, role) {
  if (typeof input !== "string" || !/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(input)) {
    throw new TypeError(role + " must be an explicit IPv4 loopback HTTP origin");
  }
  const parsed = new URL(input);
  if (!parsed.port || parsed.origin !== input || Number(parsed.port) < 1024) {
    throw new TypeError(role + " must use its own unprivileged local port");
  }
  return parsed;
}

export function makeLocalPilotProfile(config) {
  if (config?.mode !== "scripted-local") {
    throw new TypeError("Only the local scripted provider profile is allowed");
  }
  const app = localOrigin(config.appOrigin, "app");
  const db = localOrigin(config.databaseOrigin, "database");
  const provider = localOrigin(config.providerOrigin, "provider");
  if (new Set([app.port, db.port, provider.port]).size !== 3) {
    throw new TypeError("App, database, and provider must have distinct listening ports");
  }

  const limits = Object.fromEntries(
    Object.entries(MAX_LIMITS).map(([metric, max]) => {
      const value = config.limits?.[metric];
      if (!Number.isSafeInteger(value) || value <= 0 || value > max) {
        throw new TypeError("Out-of-range private pilot limit: " + metric);
      }
      return [metric, value];
    }),
  );

  // Never spread process.env, config.env, or production alias values here.
  // An explicit local URL avoids router and managed-Supabase fallbacks.
  const endpointEnv = {
    AGENT_WORKER_ORIGIN: app.origin,
    BW_SUPABASE_URL: db.origin,
    SUPABASE_URL: db.origin,
    VITE_SUPABASE_URL: db.origin,
    NORMAL_AGENT_INFERENCE: "omniroute",
    OMNIROUTE_FREE_COMBO: "harness2-scripted-fixture",
    OMNIROUTE_BASE_URL: provider.origin + "/v1",
  };

  return Object.freeze({
    environment: "isolated-qa",
    limits: Object.freeze(limits),
    endpointEnv: Object.freeze(endpointEnv),
  });
}
