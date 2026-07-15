/**
 * Vite plugin that removes the source-injection transform from the internal
 * TanStack Devtools plugin installed by the Lovable config wrapper. This is
 * the only reliable way to prevent `data-tsd-source` attributes from appearing
 * in dev SSR output, which causes the hydration mismatch crash in the Replit
 * preview.
 */
export function disableDevtoolsSourcePlugin() {
  return {
    name: "disable-devtools-source",
    enforce: "post",
    apply: "serve",
    configResolved(config) {
      for (const p of config.plugins) {
        // TanStack devtools source-injection plugin names vary by version.
        if (
          p.name?.startsWith("tanstack-virtual-file") ||
          p.name?.startsWith("tanstack-devtools") ||
          p.name?.startsWith("@tanstack/devtools") ||
          p.name === "tanstack-devtools-vite" ||
          p.name === "devtools"
        ) {
          if (p.transform) p.transform = () => null;
          if (p.load) p.load = () => null;
        }
      }
    },
  };
}
