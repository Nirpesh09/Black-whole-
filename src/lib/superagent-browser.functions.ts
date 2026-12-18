import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * Browser takeover — lets the user grab manual control of the Superagent's
 * HyperBrowser session. While takeover is active, agent browser actions
 * refuse politely so the two don't fight over the same browser.
 */

export const startBrowserComputer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { builderAccess } = await import("./builder-access.server");
    if (!(await builderAccess(context.userId)).allowed)
      throw new Error("An active Superagent plan is required.");
    const { openComputer } = await import("./hyperbrowser.server");
    try {
      return await openComputer(context.userId);
    } catch {
      throw new Error(
        "Could not connect to the cloud browser. Check HyperBrowser configuration and quota, then retry.",
      );
    }
  });

export const controlBrowserComputer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        sessionId: z.string().min(1).max(200),
        action: z.enum(["take", "release", "stop"]),
      })
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    const { controlComputer, hbCloseSession } = await import("./hyperbrowser.server");
    if (data.action === "stop") {
      await hbCloseSession(context.userId, data.sessionId);
      return { takeover: false };
    }
    return controlComputer(context.userId, data.sessionId, data.action === "take");
  });
