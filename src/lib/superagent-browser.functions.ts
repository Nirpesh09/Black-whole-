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
    const { joinComputer } = await import("./superagent-browser.server");
    // Discover the same warm browser used by browser_open, including on a
    // different worker. Never open an empty primary over a starting fallback.
    const active = await joinComputer(context.userId).catch((error) => {
      if (
        process.env.HYPERBROWSER_API_KEY &&
        error instanceof Error &&
        !error.message.includes("starting")
      )
        return null;
      throw new Error(
        "Could not check the existing computer. Wait for the browser to start, then reconnect.",
      );
    });
    if (active) return { ...active, driver: "sandbox" as const, liveUrl: null };
    try {
      return { ...(await openComputer(context.userId)), driver: "hyper" as const, frame: null };
    } catch (error) {
      const { HyperBrowserUnavailableError } = await import("./hyperbrowser.server");
      if (error instanceof HyperBrowserUnavailableError && process.env.E2B_API_KEY) {
        const fresh = await joinComputer(context.userId, true).catch(() => null);
        if (fresh) return { ...fresh, driver: "sandbox" as const, liveUrl: null };
      }
      throw new Error(
        !process.env.HYPERBROWSER_API_KEY && !process.env.E2B_API_KEY
          ? "No interactive browser is configured. The site owner must connect HyperBrowser or E2B."
          : "Computer unavailable. Check the browser provider, quota and session configuration, then retry.",
      );
    }
  });

const inputSchema = z.discriminatedUnion("op", [
  z.object({ op: z.enum(["view", "take", "release", "stop"]) }),
  z.object({
    op: z.literal("click"),
    x: z.number().int().min(0).max(1279),
    y: z.number().int().min(0).max(859),
  }),
  z.object({ op: z.literal("text"), text: z.string().min(1).max(1200) }),
  z.object({
    op: z.literal("key"),
    key: z.enum([
      "Enter",
      "Tab",
      "Backspace",
      "Escape",
      "ArrowUp",
      "ArrowDown",
      "ArrowRight",
      "ArrowLeft",
      "Delete",
      "Shift+Tab",
    ]),
  }),
  z.object({ op: z.literal("scroll"), dy: z.number().int().min(-800).max(800) }),
]);
export type ComputerInput = z.infer<typeof inputSchema>;

export const controlSandboxComputer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ sessionId: z.string().min(1).max(200), input: inputSchema }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { driveComputer } = await import("./superagent-browser.server");
    try {
      return await driveComputer(context.userId, data.sessionId, data.input);
    } catch {
      throw new Error("Input was not confirmed. Reconnect and check the page before trying again.");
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
