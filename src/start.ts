import { createStart, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";
import { MAINTENANCE, isMaintenanceActive, requestHasBypass } from "@/lib/maintenance";

const errorMiddleware = createMiddleware().server(async ({ next, request }) => {
  if (new URL(request.url).pathname.startsWith("/lovable/")) {
    return next();
  }
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});


/**
 * Maintenance window. The page itself is rendered by the root gate, but a
 * crawler must also be told the truth: while the window is open, HTML
 * documents answer 503 with Retry-After, which is Google's documented signal
 * for a temporary outage (a 200 "we are closed" page is the thing that looks
 * like thin content). Assets, the API and the SEO files keep working.
 */
// The maintenance gate is intentionally NOT a request middleware. Two attempts
// at rewriting the document response (stream re-wrap, then buffered rebuild with
// immutable headers) each shipped a broken page: first an empty body, then a 500.
// The gate now lives entirely in the React root (src/routes/__root.tsx), which
// renders the countdown as normal HTML. A shutdown page does not need to change
// HTTP status to work, and this way it cannot take the site down by accident.

export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [errorMiddleware],
}));
