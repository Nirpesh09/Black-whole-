import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getRequestIP, getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

function requestMeta() {
  let ip: string | null = null;
  try {
    ip = safeHeader("cf-connecting-ip"); // only Cloudflare-set header is trusted
  } catch {
    ip = null;
  }
  const ua = safeHeader("user-agent");
  const country = safeHeader("cf-ipcountry") ?? safeHeader("x-vercel-ip-country");
  return { ip, ua, country };
}

function safeHeader(name: string): string | null {
  try {
    return getRequestHeader(name) ?? null;
  } catch {
    return null;
  }
}

/** Records a user action with IP / UA / country. Called after sign-in and key events. */
export const logActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { actionType: string; details?: Record<string, unknown> }) =>
    z
      .object({
        actionType: z.literal("session"),
        details: z.record(z.string(), z.unknown()).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context }) => {
    const { ip, ua, country } = requestMeta();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("activity_log").insert({
      user_id: context.userId,
      action_type: "session",
      ip,
      user_agent: ua,
      country,
      metadata: { source: "client_session" } as never,
    });
    return { ok: true };
  });

/** The signed-in user's moderation state — drives the "account suspended/banned" gate. */
export const getMyModeration = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("account_moderation")
      .select("status, suspended_until, reason, auto_unsuspend")
      .eq("user_id", context.userId)
      .maybeSingle();

    if (error) throw new Error("Could not verify access. Please retry.");
    if (!data) return { status: "active" as const, reason: null, suspended_until: null };

    // Auto-unsuspend when the window has elapsed.
    if (
      data.status === "suspended" &&
      data.suspended_until &&
      new Date(data.suspended_until).getTime() < Date.now()
    ) {
      if (data.auto_unsuspend) {
        await supabaseAdmin
          .from("account_moderation")
          .update({ status: "active", suspended_until: null, reason: null })
          .eq("user_id", context.userId)
          .eq("status", "suspended")
          .eq("suspended_until", data.suspended_until);
      }
      return { status: "active" as const, reason: null, suspended_until: null };
    }

    return {
      status: data.status as "active" | "suspended" | "banned",
      reason: data.reason,
      suspended_until: data.suspended_until,
    };
  });
