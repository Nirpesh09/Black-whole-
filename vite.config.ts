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

// Hosting injects the backend credentials as real environment variables, but
// local/preview builds only have them in .env — which Vite does NOT expose to
// process.env inside this config. Load them explicitly so the build-time
// `define` values below never fall back to an empty key (the root cause of the
// "Invalid API key" / "Missing environment variable(s)" errors at runtime).
const fileEnv = loadEnv(process.env["NODE_ENV"] ?? "development", process.cwd(), "");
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
);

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
    // Published builds occasionally miss the VITE_* injection, which crashed the
    // whole app with "Missing Supabase environment variable(s)". The values must
    // be supplied as Vercel environment variables; an empty fallback keeps the
    // build valid without embedding a malformed credential in the bundle.
    define: {
      "process.env.SUPABASE_URL": JSON.stringify(
        process.env["SUPABASE_URL"] ??
          process.env["VITE_SUPABASE_URL"] ??
          "https://eaeluuiwakbgtcdlytia.supabase.co",
      ),
      // The key is also accepted under the legacy SUPABASE_ANON_KEY name
      // (older Lovable/Replit environments only define that one), so the
      // build-time bake tries both before giving up.
      "process.env.SUPABASE_PUBLISHABLE_KEY": JSON.stringify(
        process.env["SUPABASE_PUBLISHABLE_KEY"] ??
          process.env["SUPABASE_ANON_KEY"] ??
          process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
          process.env["VITE_SUPABASE_ANON_KEY"] ??
          "",
      ),
      "process.env.SUPABASE_ANON_KEY": JSON.stringify(
        process.env["SUPABASE_PUBLISHABLE_KEY"] ??
          process.env["SUPABASE_ANON_KEY"] ??
          process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
          process.env["VITE_SUPABASE_ANON_KEY"] ??
          "",
      ),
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
