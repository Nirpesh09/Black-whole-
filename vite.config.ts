// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";
import { disableDevtoolsSourcePlugin } from "./.vite-plugins/disable-devtools-source.js";
import { securityHeadersPlugin } from "./.vite-plugins/security-headers-plugin.js";
import { securityRouteRules, cacheRouteRules } from "./.vite-plugins/security-headers.js";
import { loadEnv } from "vite";
import path from "node:path";
import fs from "node:fs";

// Hosting injects the backend credentials as real environment variables, but
// local/preview builds only have them in .env — which Vite does NOT expose to
// process.env inside this config. Load them explicitly so the build-time
// `define` values below never fall back to an empty key (the root cause of the
// "Invalid API key" / "Missing environment variable(s)" errors at runtime).
const fileEnv = loadEnv(process.env["NODE_ENV"] ?? "development", process.cwd(), "");
// Server routes (email sending) need non-VITE vars on process.env; never put these in define.
for (const [k, v] of Object.entries(fileEnv)) if (process.env[k] === undefined) process.env[k] = v;
const pick = (...names: string[]) => {
  for (const name of names) {
    const value = process.env[name] ?? fileEnv[name];
    if (value) return value;
  }
  return "";
};

/**
 * The canonical Supabase project is the one in `supabase/config.toml` — that is the
 * project the CLI pushes every migration in `supabase/migrations/` to. Reading it here
 * keeps this file from silently drifting onto a stale project again: the previous
 * hardcoded fallback pointed at a retired project whose legacy JWT anon key still
 * resolved, so builds without env vars quietly read and wrote the wrong database
 * instead of failing.
 */
function projectFromConfigToml(): string {
  try {
    const toml = fs.readFileSync(path.resolve(process.cwd(), "supabase/config.toml"), "utf8");
    return toml.match(/^\s*project_id\s*=\s*"([^"]+)"/m)?.[1] ?? "";
  } catch {
    return "";
  }
}

const CONFIG_PROJECT_ID = projectFromConfigToml();
const FALLBACK_PROJECT_ID = CONFIG_PROJECT_ID || "mwefmfjwdhwmvqpygftd";
const FALLBACK_PUBLISHABLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVhZWx1dWl3YWtiZ3RjZGx5dGlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIxOTQwODUsImV4cCI6MjA5Nzc3MDA4NX0.e79ShyQ2odimHDP7OZaI41vLkmmpyF7C4_MBk9CBhmQ";

const SUPABASE_URL =
  pick("SUPABASE_URL", "VITE_SUPABASE_URL") || `https://${FALLBACK_PROJECT_ID}.supabase.co`;
const SUPABASE_KEY =
  pick(
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_ANON_KEY",
    "VITE_SUPABASE_PUBLISHABLE_KEY",
    "VITE_SUPABASE_ANON_KEY",
  ) || FALLBACK_PUBLISHABLE_KEY;

// Fail loudly rather than silently building against the wrong database.
if (
  !pick("SUPABASE_URL", "VITE_SUPABASE_URL") ||
  !pick(
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_ANON_KEY",
    "VITE_SUPABASE_PUBLISHABLE_KEY",
    "VITE_SUPABASE_ANON_KEY",
  )
) {
  console.warn(
    `[vite] SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY not set — falling back to the project in ` +
      `supabase/config.toml (${FALLBACK_PROJECT_ID}). Set real env vars for production builds.`,
  );
}
const urlProjectId = SUPABASE_URL.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1];
if (CONFIG_PROJECT_ID && urlProjectId && urlProjectId !== CONFIG_PROJECT_ID) {
  console.error(
    `[vite] Supabase project mismatch: env points at "${urlProjectId}" but supabase/config.toml ` +
      `(where all migrations are applied) says "${CONFIG_PROJECT_ID}". The app will read and write ` +
      `a database that does not have this repo's schema.`,
  );
}

export default defineConfig({
  // Lovable hosts this app on its Cloudflare-based pipeline, and Nitro v3's
  // preset is named "cloudflare-module" (the bare "cloudflare" name errors
  // with "Nitro entry is missing"). Note: inside the Lovable build sandbox
  // this preset is forced to cloudflare-module anyway; this explicit value
  // matters for local/offline builds so they mirror what Lovable deploys.
  nitro: {
    preset: "cloudflare-module",
    // `public/_headers` is a Cloudflare Pages / Netlify convention that Vercel never
    // reads, so the security headers documented in DOCS.md §14 were inert. Nitro emits
    // them for real on every preset. `/p/**` gets a looser CSP because a `srcDoc`
    // iframe inherits its parent's policy and published user sites load their own
    // assets — see `.vite-plugins/security-headers.ts`.
    //
    // `routeRules` is forwarded to Nitro at runtime (the wrapper spreads the whole
    // object into `nitro()` and even checks for `nitro.routeRules` when deciding
    // whether to emit a route manifest), but the wrapper's TypeScript surface is
    // deliberately narrow — "Nitro v3 is still pre-RC, so we only expose stable
    // build-time knobs". The cast is scoped to that one key.
    ...({ routeRules: { ...securityRouteRules, ...cacheRouteRules } } as object),
  } as { preset: string },
  plugins: [disableDevtoolsSourcePlugin(), securityHeadersPlugin(), mcpPlugin()],
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    build: {
      // Split the monolithic bundle: vendor chunks load in parallel and
      // cache independently. Route-level code stays in per-route chunks
      // via TanStack Start's automatic splitting.
      rollupOptions: {
        output: {
          // Rolldown (Vite 7) only accepts the function form of manualChunks —
          // the object form throws "manualChunks is not a function" at build time.
          manualChunks(id: string) {
            if (!id.includes("node_modules")) return undefined;
            if (id.includes("@radix-ui/")) return "vendor-radix";
            if (id.includes("framer-motion") || id.includes("motion-dom") || id.includes("motion-utils"))
              return "vendor-motion";
            if (/(^|\/)node_modules\/(react|react-dom|scheduler)\//.test(id)) return "vendor-react";
            return undefined;
          },
        },
      },
      // Separate CSS per async chunk instead of one 458KB file.
      cssCodeSplit: true,
    },
    resolve: {
      // React Email imports the legacy sub-paths `entities/lib/decode.js`.
      // Those files only exist in a nested entities@4 copy whose availability
      // depends on the installer's hoisting (Lovable's build sandbox had the
      // file at config time but could not load it at bundle time, failing
      // every build since Sept 30). The files are now vendored in
      // vendor/entities-legacy/ (copied verbatim from entities@4.5.0) so the
      // alias is unconditional and layout-independent.
      alias: {
        "entities/lib/decode.js": path.resolve(process.cwd(), "vendor/entities-legacy/decode.js"),
        "entities/lib/encode.js": path.resolve(process.cwd(), "vendor/entities-legacy/encode.js"),
      },
    },
    // Published builds occasionally miss the VITE_* injection, which crashed the
    // whole app with "Missing Supabase environment variable(s)" / "Invalid API
    // key". Bake the resolved values in so both naming schemes always work.
    define: {
      "process.env.SUPABASE_URL": JSON.stringify(SUPABASE_URL),
      "process.env.SUPABASE_PUBLISHABLE_KEY": JSON.stringify(SUPABASE_KEY),
      "process.env.SUPABASE_ANON_KEY": JSON.stringify(SUPABASE_KEY),
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(SUPABASE_URL),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(SUPABASE_KEY),
      "import.meta.env.VITE_SUPABASE_ANON_KEY": JSON.stringify(SUPABASE_KEY),
    },
    server: {
      host: "0.0.0.0",
      allowedHosts: true,
      // Lovable's sandbox forces 8080; every other host (v0 preview, local dev)
      // gets the conventional 3000 unless PORT says otherwise.
      port: Number(process.env["PORT"] ?? process.env["DEV_PORT"]) || 3000,
    },
  },
});
