import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const worker = "blackwhole-app";
const url = "https://jmzinowvcsffqcqycsuw.supabase.co";
const aliases = ["BW_SUPABASE_URL", "SUPABASE_URL", "VITE_SUPABASE_URL"];
const publicAliases = [
  "BW_SUPABASE_PUBLISHABLE_KEY",
  "BW_SUPABASE_ANON_KEY",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_ANON_KEY",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "VITE_SUPABASE_ANON_KEY",
];

export function buildSettings(env) {
  const key = env.BW_SUPABASE_PUBLISHABLE_KEY;
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? "")) {
    throw new Error("Set the owned Supabase publishable key in Cloudflare build settings.");
  }
  if (env.WRANGLER_CI_OVERRIDE_NAME && env.WRANGLER_CI_OVERRIDE_NAME !== worker) {
    throw new Error("This build is only for the separate Black Whole Worker.");
  }
  if (
    aliases.some((name) => env[name] && env[name] !== url) ||
    publicAliases.some((name) => env[name] && env[name] !== key)
  ) {
    throw new Error("Conflicting Supabase aliases; refusing to build.");
  }
  if (
    Object.entries(env).some(
      ([name, value]) =>
        name.startsWith("VITE_") &&
        (/^sb_secret_/.test(value ?? "") ||
          (() => {
            try {
              return (
                JSON.parse(Buffer.from(value.split(".")[1], "base64url")).role === "service_role"
              );
            } catch {
              return false;
            }
          })()),
    )
  ) {
    throw new Error("Private credentials cannot be present in public build settings.");
  }
  const runtimeOnly = [
    "BW_SUPABASE_SERVICE_ROLE_KEY",
    "BW_SERVICE_ROLE_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_SECRET_KEY",
    "BW_RESEND_API_KEY",
  ];
  if (runtimeOnly.some((name) => env[name])) {
    throw new Error("Server secrets belong in Worker runtime settings, not build settings.");
  }
  const bindings = {
    BW_SUPABASE_ONLY: "1",
    BW_SUPABASE_URL: url,
    BW_SUPABASE_PUBLISHABLE_KEY: key,
    SITE_URL: "https://blackwhole.online",
  };
  const buildEnv = {
    ...env,
    ...bindings,
    SUPABASE_URL: url,
    VITE_SUPABASE_URL: url,
    SUPABASE_PUBLISHABLE_KEY: key,
    VITE_SUPABASE_PUBLISHABLE_KEY: key,
  };
  return { bindings, buildEnv };
}

export function workerConfig(generated, bindings, { privateQa = false } = {}) {
  if (
    generated.main !== "index.mjs" ||
    generated.assets?.directory !== "../public" ||
    !generated.compatibility_flags?.includes("nodejs_compat") ||
    generated.no_bundle !== true ||
    !generated.rules?.some((rule) => rule.type === "ESModule" && rule.globs?.includes("**/*.mjs"))
  ) {
    throw new Error("Unexpected Nitro output; refusing to package the Worker.");
  }
  return {
    name: worker,
    main: privateQa ? "private-qa-entry.mjs" : generated.main,
    compatibility_date: generated.compatibility_date,
    compatibility_flags: generated.compatibility_flags,
    assets: privateQa ? { ...generated.assets, run_worker_first: true } : generated.assets,
    // Nitro already produced a module bundle; bundling again breaks lazily loaded dependencies.
    no_bundle: true,
    rules: generated.rules,
    workers_dev: false,
    preview_urls: false,
    routes: [],
    keep_vars: true,
    vars: bindings,
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { bindings, buildEnv } = buildSettings(process.env);
  const privateQa = process.env.BW_ENABLE_PRIVATE_QA === "1";
  const build = spawnSync("npm", ["run", "build"], { env: buildEnv, stdio: "inherit" });
  if (build.status !== 0) process.exit(build.status ?? 1);
  const generated = JSON.parse(readFileSync(".output/server/wrangler.json", "utf8"));
  if (privateQa) {
    copyFileSync(
      new URL("./cloudflare-private-qa-gate.mjs", import.meta.url),
      ".output/server/private-qa-gate.mjs",
    );
    copyFileSync(
      new URL("./cloudflare-private-qa-entry.mjs", import.meta.url),
      ".output/server/private-qa-entry.mjs",
    );
  }
  writeFileSync(
    ".output/server/wrangler.cutover.json",
    JSON.stringify(workerConfig(generated, bindings, { privateQa }), null, 2) + "\n",
  );
}
