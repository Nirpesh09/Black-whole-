// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";
import { disableDevtoolsSourcePlugin } from "./.vite-plugins/disable-devtools-source.js";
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
const SUPABASE_URL =
  pick("SUPABASE_URL", "VITE_SUPABASE_URL") || "https://eaeluuiwakbgtcdlytia.supabase.co";
const SUPABASE_KEY = pick(
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_ANON_KEY",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "VITE_SUPABASE_ANON_KEY",
) || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVhZWx1dWl3YWtiZ3RjZGx5dGlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIxOTQwODUsImV4cCI6MjA5Nzc3MDA4NX0.e79ShyQ2odimHDP7OZaI41vLkmmpyF7C4_MBk9CBhmQ";

export default defineConfig({
  // Vercel needs Nitro's Vercel adapter so the TanStack Start server routes and
  // server functions are deployed as Vercel functions instead of being built
  // with the config package's Cloudflare default.
  nitro: {
    preset: "vercel",
  },
  plugins: [disableDevtoolsSourcePlugin(), mcpPlugin()],
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    resolve: {
      // React Email imports legacy `entities/lib/*`. Only alias to its nested
      // v4 copy when the installer actually created one; otherwise the root
      // copy already provides these files.
      alias: fs.existsSync(
        path.resolve(process.cwd(), "node_modules/@react-email/render/node_modules/entities/lib/decode.js"),
      )
        ? {
            "entities/lib/decode.js": path.resolve(
              process.cwd(),
              "node_modules/@react-email/render/node_modules/entities/lib/decode.js",
            ),
            "entities/lib/encode.js": path.resolve(
              process.cwd(),
              "node_modules/@react-email/render/node_modules/entities/lib/encode.js",
            ),
          }
        : {},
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
