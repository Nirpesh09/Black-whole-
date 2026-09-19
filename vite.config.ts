// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";
import { disableDevtoolsSourcePlugin } from "./.vite-plugins/disable-devtools-source.js";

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
    // whole app with "Missing Supabase environment variable(s)". These are public
    // values (project URL + publishable anon key), so bake them in as a fallback.
    define: {
      "process.env.SUPABASE_URL": JSON.stringify(
        process.env["SUPABASE_URL"] ??
          process.env["VITE_SUPABASE_URL"] ??
          "https://eaeluuiwakbgtcdlytia.supabase.co",
      ),
      "process.env.SUPABASE_PUBLISHABLE_KEY": JSON.stringify(
        process.env["SUPABASE_PUBLISHABLE_KEY"] ??
          process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
          "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVhZWx1dWl3YWt iYS5jb20iLCJpYXQiOjE3ODIxOTQwODUsImV4cCI6MjA5Nzc3MDA4NX0.e79ShyQ2odimHDP7OZaI",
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
