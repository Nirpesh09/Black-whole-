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

// A structured, sandboxed plan. Nothing here mutates state — it just
// describes an intended action for the owner to review and confirm.
export const PlanSchema = z.object({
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
export type WarpMasterPlan = z.infer<typeof PlanSchema>;

export type WarpMasterProposal = {
  plan: WarpMasterPlan;
  /** Human-readable summary of what WILL happen if confirmed. */
  preview: string;
  /** Risk band shown in UI: read-only, reversible, or destructive. */
  risk: "read" | "reversible" | "destructive";
  /** True if the action mutates state. Read-only plans can auto-run. */
  requiresConfirmation: boolean;
  /** The original owner command for audit. */
  command: string;
};

export type WarpMasterResult = {
  action: string;
  summary: string;
  ok: boolean;
  data?: Record<string, JsonValue>;
};

function describePlan(plan: WarpMasterPlan): { preview: string; risk: WarpMasterProposal["risk"] } {
  switch (plan.action) {
    case "get_stats":
      return { preview: "Read platform metrics (users, credits, generated apps). No changes.", risk: "read" };
    case "grant_admin":
      return { preview: `Grant admin role to ${plan.target_email}.`, risk: "destructive" };
    case "revoke_admin":
      return { preview: `Revoke admin role from ${plan.target_email}.`, risk: "reversible" };
    case "adjust_credits": {
      const d = plan.credits_delta ?? 0;
      return {
        preview: `${d >= 0 ? "Add" : "Remove"} ${Math.abs(d)} credits ${d >= 0 ? "to" : "from"} ${plan.target_email}.`,
        risk: "reversible",
      };
    }
    case "suspend_user":
      return { preview: `Suspend ${plan.target_email} for 7 days${plan.reason ? ` (reason: ${plan.reason})` : ""}.`, risk: "destructive" };
    case "reinstate_user":
      return { preview: `Reinstate ${plan.target_email}.`, risk: "reversible" };
    default:
      return { preview: `Log change-spec: ${(plan.spec ?? "").slice(0, 240)}`, risk: "read" };
  }
}

async function parseCommandToPlan(command: string): Promise<WarpMasterPlan> {
  const { generateText, Output } = await import("ai");
  const { getModelProvider } = await import("./ai-gateway.server");
  try {
    const { output } = await generateText({
      model: getModelProvider("gemini-flash"),
      output: Output.object({ schema: PlanSchema }),
      prompt: `You are Warp Master's command router. Convert the owner's instruction into a single structured action.
Actions:
- get_stats: platform metrics.
- grant_admin / revoke_admin: needs target_email.
- adjust_credits: needs target_email and credits_delta.
- suspend_user / reinstate_user: needs target_email; reason optional.
- change_request: any code/UI/deploy change — put a concise change-spec in "spec".
Set unused fields to null.

Owner instruction: """${command}"""`,
    });
    return output;
  } catch (e) {
    console.error("Warp Master parse failed", e);
    return { action: "change_request", target_email: null, credits_delta: null, reason: null, spec: command };
  }
}

/**
 * STEP 1 — Plan only. Sandboxed: never mutates state. Returns a proposal
 * the owner must confirm before it executes.
 */
export const planWarpMasterCommand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { command: string }) =>
    z.object({ command: z.string().min(1).max(2000) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<WarpMasterProposal> => {
    assertOwner(context.claims as Record<string, unknown> | undefined);
    const plan = await parseCommandToPlan(data.command);
    const { preview, risk } = describePlan(plan);
    const proposal: WarpMasterProposal = {
      plan,
      preview,
      risk,
      requiresConfirmation: risk !== "read",
      command: data.command,
    };
    // Log the plan step for audit (staged, not executed).
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("warp_master_log").insert({
      user_id: context.userId,
      command: data.command,
      change_summary: { stage: "planned", action: plan.action, preview, risk } as never,
      status: "planned",
    });
    return proposal;
  });

/**
 * STEP 2 — Execute a plan the owner has explicitly confirmed.
 * Requires `confirm: true` in the payload; refuses otherwise.
 */
export const executeWarpMasterPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { plan: WarpMasterPlan; command: string; confirm: boolean }) =>
    z
      .object({ plan: PlanSchema, command: z.string().min(1).max(2000), confirm: z.literal(true) })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<WarpMasterResult> => {
    assertOwner(context.claims as Record<string, unknown> | undefined);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const plan = data.plan;

    async function findUserId(email: string): Promise<string | null> {
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
      const u = list?.users?.find((x) => x.email?.toLowerCase() === email.toLowerCase());
      return u?.id ?? null;
    }

    let result: WarpMasterResult;

    switch (plan.action) {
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
        if (!plan.target_email) throw new Error("Which user? Please include an email.");
        const uid = await findUserId(plan.target_email);
        if (!uid) throw new Error(`No user found for ${plan.target_email}`);
        if (plan.action === "grant_admin") {
          await supabaseAdmin
            .from("user_roles")
            .upsert({ user_id: uid, role: "admin" }, { onConflict: "user_id,role" });
        } else {
          await supabaseAdmin.from("user_roles").delete().eq("user_id", uid).eq("role", "admin");
        }
        result = {
          action: plan.action,
          ok: true,
          summary: `${plan.action === "grant_admin" ? "Granted" : "Revoked"} admin for ${plan.target_email}.`,
        };
        break;
      }
      case "adjust_credits": {
        if (!plan.target_email || plan.credits_delta == null)
          throw new Error("Need an email and a credit amount.");
        const uid = await findUserId(plan.target_email);
        if (!uid) throw new Error(`No user found for ${plan.target_email}`);
        const { data: row } = await supabaseAdmin
          .from("credits")
          .select("balance")
          .eq("user_id", uid)
          .maybeSingle();
        const balance = Math.max(0, (row?.balance ?? 0) + plan.credits_delta);
        await supabaseAdmin.from("credits").upsert({ user_id: uid, balance }, { onConflict: "user_id" });
        await supabaseAdmin.from("credit_ledger").insert({
          user_id: uid,
          delta: plan.credits_delta,
          reason: `[warp-master] ${plan.reason ?? "owner adjustment"}`,
        });
        result = {
          action: "adjust_credits",
          ok: true,
          summary: `${plan.credits_delta > 0 ? "Added" : "Removed"} ${Math.abs(plan.credits_delta)} credits for ${plan.target_email}. New balance: ${balance}.`,
        };
        break;
      }
      case "suspend_user":
      case "reinstate_user": {
        if (!plan.target_email) throw new Error("Which user? Please include an email.");
        const uid = await findUserId(plan.target_email);
        if (!uid) throw new Error(`No user found for ${plan.target_email}`);
        if (plan.action === "suspend_user") {
          await supabaseAdmin.from("account_moderation").upsert(
            {
              user_id: uid,
              status: "suspended",
              suspended_until: new Date(Date.now() + 7 * 86_400_000).toISOString(),
              reason: plan.reason ?? "Suspended by Warp Master",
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
          action: plan.action,
          ok: true,
          summary: `${plan.action === "suspend_user" ? "Suspended" : "Reinstated"} ${plan.target_email}.`,
        };
        break;
      }
      default: {
        result = {
          action: "change_request",
          ok: true,
          summary:
            "Logged as a change-spec. App source, UI, and deploys are managed through Lovable — this request is recorded for the build pipeline.",
          data: { spec: plan.spec ?? data.command },
        };
      }
    }

    await supabaseAdmin.from("warp_master_log").insert({
      user_id: context.userId,
      command: data.command,
      change_summary: {
        stage: "executed",
        action: result.action,
        summary: result.summary,
        data: result.data ?? null,
      } as never,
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
