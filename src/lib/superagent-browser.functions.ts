import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * Browser takeover — lets the user grab manual control of the Superagent's
 * HyperBrowser session. While takeover is active, agent browser actions
 * refuse politely so the two don't fight over the same browser.
 */

export const takeBrowserControl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({}).parse(d))
  .handler(async ({ context }) => {
    const { setBrowserTakeover } = await import("./superagent-browser.server");
    setBrowserTakeover(context.userId, true);
    return { ok: true, takeover: true };
  });

export const releaseBrowserControl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({}).parse(d))
  .handler(async ({ context }) => {
    const { setBrowserTakeover } = await import("./superagent-browser.server");
    setBrowserTakeover(context.userId, false);
    return { ok: true, takeover: false };
  });

export const getBrowserTakeoverState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({}).parse(d))
  .handler(async ({ context }) => {
    const { isBrowserTakeover } = await import("./superagent-browser.server");
    return { takeover: isBrowserTakeover(context.userId) };
  });
