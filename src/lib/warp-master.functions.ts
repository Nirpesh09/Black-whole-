import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const OWNER_EMAIL = "parulnirpesh@gmail.com";

function assertOwner(claims: Record<string, unknown> | undefined) {
  const email = (claims?.email as string | undefined)?.toLowerCase();
  if (email !== OWNER_EMAIL) throw new Error("FORBIDDEN: Warp Master is owner-only.");
  return email;
}

type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };

export type WarpMasterResult = {
  action: string;
  summary: string;
  ok: boolean;
  data?: Record<string, JsonValue>;
};

/**
 * Warp Master — owner-only natural-language controller.
 * Gemini parses the command into a structured action; real actions execute
 * against the live backend, source-level requests are logged as change-specs.
 */
export const runWarpMasterCommand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { command: string }) =>
    z.object({ command: z.string().min(1).max(2000) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<WarpMasterResult> => {
    assertOwner(context.claims as Record<string, unknown> | undefined);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // 1) Parse the command into a structured action via Gemini.
    const { generateText, Output } = await import("ai");
    const { getModelProvider } = await import("./ai-gateway.server");

    const schema = z.object({
      action: z.enum([
        "get_stats",
        "grant_admin",
        "revoke_admin",
        "adjust_credits",
        "suspend_user",
        "reinstate_user",
        "change_request",
      ]),
      target_email: z.string().nullable(),
      credits_delta: z.number().nullable(),
      reason: z.string().nullable(),
      spec: z.string().nullable(),
    });

    let parsed: z.infer<typeof schema>;
    try {
      const { output } = await generateText({
        model: getModelProvider("gemini-flash"),
        output: Output.object({ schema }),
        prompt: `You are Warp Master's command router. Convert the owner's instruction into a single structured action.
Actions:
- get_stats: platform metrics (users, credits, apps).
- grant_admin / revoke_admin: needs target_email.
- adjust_credits: needs target_email and credits_delta (positive to add, negative to remove).
- suspend_user / reinstate_user: needs target_email; reason optional.
- change_request: any request to modify the app's code, UI, design, features, or deploy — put a concise engineering change-spec in "spec".
Set unused fields to null.

Owner instruction: """${data.command}"""`,
      });
      parsed = output;
    } catch (e) {
      console.error("Warp Master parse failed", e);
      parsed = { action: "change_request", target_email: null, credits_delta: null, reason: null, spec: data.command };
    }

    async function findUserId(email: string): Promise<string | null> {
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
      const u = list?.users?.find((x) => x.email?.toLowerCase() === email.toLowerCase());
      return u?.id ?? null;
    }

    let result: WarpMasterResult;

    switch (parsed.action) {
      case "get_stats": {
        const [{ count: users }, { count: apps }, { data: credits }] = await Promise.all([
          supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
          supabaseAdmin.from("agent_generated_sites").select("id", { count: "exact", head: true }),
          supabaseAdmin.from("credits").select("balance"),
        ]);
        const totalCredits = (credits ?? []).reduce((s, r) => s + (r.balance ?? 0), 0);
        result = {
          action: "get_stats",
          ok: true,
          summary: `${users ?? 0} users · ${apps ?? 0} generated apps · ${totalCredits} credits in circulation.`,
          data: { users: users ?? 0, apps: apps ?? 0, totalCredits },
        };
        break;
      }
      case "grant_admin":
      case "revoke_admin": {
        if (!parsed.target_email) throw new Error("Which user? Please include an email.");
        const uid = await findUserId(parsed.target_email);
        if (!uid) throw new Error(`No user found for ${parsed.target_email}`);
        if (parsed.action === "grant_admin") {
          await supabaseAdmin.from("user_roles").upsert(
            { user_id: uid, role: "admin" },
            { onConflict: "user_id,role" },
          );
        } else {
          await supabaseAdmin.from("user_roles").delete().eq("user_id", uid).eq("role", "admin");
        }
        result = {
          action: parsed.action,
          ok: true,
          summary: `${parsed.action === "grant_admin" ? "Granted" : "Revoked"} admin for ${parsed.target_email}.`,
        };
        break;
      }
      case "adjust_credits": {
        if (!parsed.target_email || parsed.credits_delta == null)
          throw new Error("Need an email and a credit amount.");
        const uid = await findUserId(parsed.target_email);
        if (!uid) throw new Error(`No user found for ${parsed.target_email}`);
        const { data: row } = await supabaseAdmin
          .from("credits")
          .select("balance")
          .eq("user_id", uid)
          .maybeSingle();
        const balance = Math.max(0, (row?.balance ?? 0) + parsed.credits_delta);
        await supabaseAdmin.from("credits").upsert({ user_id: uid, balance }, { onConflict: "user_id" });
        await supabaseAdmin.from("credit_ledger").insert({
          user_id: uid,
          delta: parsed.credits_delta,
          reason: `[warp-master] ${parsed.reason ?? "owner adjustment"}`,
        });
        result = {
          action: "adjust_credits",
          ok: true,
          summary: `${parsed.credits_delta > 0 ? "Added" : "Removed"} ${Math.abs(parsed.credits_delta)} credits for ${parsed.target_email}. New balance: ${balance}.`,
        };
        break;
      }
      case "suspend_user":
      case "reinstate_user": {
        if (!parsed.target_email) throw new Error("Which user? Please include an email.");
        const uid = await findUserId(parsed.target_email);
        if (!uid) throw new Error(`No user found for ${parsed.target_email}`);
        if (parsed.action === "suspend_user") {
          await supabaseAdmin.from("account_moderation").upsert(
            {
              user_id: uid,
              status: "suspended",
              suspended_until: new Date(Date.now() + 7 * 86_400_000).toISOString(),
              reason: parsed.reason ?? "Suspended by Warp Master",
              auto_unsuspend: true,
              updated_by: context.userId,
            },
            { onConflict: "user_id" },
          );
        } else {
          await supabaseAdmin.from("account_moderation").upsert(
            { user_id: uid, status: "active", suspended_until: null, reason: null, updated_by: context.userId },
            { onConflict: "user_id" },
          );
        }
        result = {
          action: parsed.action,
          ok: true,
          summary: `${parsed.action === "suspend_user" ? "Suspended" : "Reinstated"} ${parsed.target_email}.`,
        };
        break;
      }
      default: {
        result = {
          action: "change_request",
          ok: true,
          summary:
            "Logged as a change-spec. App source, UI, and deploys are managed through Lovable — this request is recorded for the build pipeline.",
          data: { spec: parsed.spec ?? data.command },
        };
      }
    }

    // 2) Log every command.
    await supabaseAdmin.from("warp_master_log").insert({
      user_id: context.userId,
      command: data.command,
      change_summary: { action: result.action, summary: result.summary, data: result.data ?? null } as never,
      status: result.ok ? "done" : "failed",
    });

    return result;
  });

export const listWarpMasterLog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    assertOwner(context.claims as Record<string, unknown> | undefined);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("warp_master_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    return data ?? [];
  });
