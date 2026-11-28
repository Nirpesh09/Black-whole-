import type { Plugin } from "vite";
import { APP_HEADERS, GAME_MODULE_HEADERS, PUBLISHED_SITE_HEADERS } from "./security-headers.js";

/**
 * Dev-server twin of the Nitro `routeRules` in `vite.config.ts`.
 *
 * Nitro's route rules only exist in the built output, so without this the headers
 * would be invisible during `npm run dev` and impossible to verify locally. Both
 * read the same definitions from `security-headers.ts`, so dev and production
 * cannot drift apart.
 */
export function securityHeadersPlugin(): Plugin {
  return {
    name: "black-hole:security-headers",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? "/").split("?")[0]!;
        // Mirrors the `/p/**` vs `/**` split in the Nitro route rules.
        const headers = url.startsWith("/p/") ? PUBLISHED_SITE_HEADERS : APP_HEADERS;
        for (const [name, value] of Object.entries(headers)) {
          if (!res.getHeader(name)) res.setHeader(name, value);
        }
        if (url.startsWith("/vendor/three/")) {
          for (const [name, value] of Object.entries(GAME_MODULE_HEADERS)) {
            if (!res.getHeader(name)) res.setHeader(name, value);
          }
        }
        next();
      });
    },
  };
}
