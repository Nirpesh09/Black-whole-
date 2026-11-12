import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  GATEWAY_SCOPES,
  createGatewayAgent,
  generateAgentKey,
  getGatewayRegistration,
  hashAgentKey,
  listGatewayRegistrations,
  revokeGatewayAgent,
  updateGatewayRegistration,
  type GatewayRegistration,
} from "./agent-gateway.server";

/**
 * Owner-only gateway controls. "Owner" is a real row in
 * public.platform_owners, seeded once in the database — never inferred from
 * a hardcoded frontend value. Every gateway decision is written to
 * admin_audit_log. The approval returns the raw API key ONCE: it is never
 * stored, never logged, and can never be shown again — the owner hands it
 * to the model and it is the model's job to keep it.
 */
async function assertOwner(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<void> {
  const { requireStaff } = await import("./staff.server");
  await requireStaff(supabase, userId, "owner");
}

async function audit(adminId: string, action: string, target: string | null, details: object) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("admin_audit_log").insert({
    admin_id: adminId,
    action,
    target_user_id: target,
    details: details as never,
  });
}

export type { GatewayRegistration };

export const listGateway = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<GatewayRegistration[]> => {
    await assertOwner(context.supabase, context.userId);
    return listGatewayRegistrations();
  });

export const approveGateway = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context.supabase, context.userId);
    const registration = await getGatewayRegistration(data.id);
    if (!registration) return { ok: false as const, error: "Registration not found." };
    if (registration.status !== "pending") {
      return { ok: false as const, error: `This registration is already ${registration.status}.` };
    }

    const apiKey = generateAgentKey();
    let username: string;
    try {
      username = await createGatewayAgent(registration.model_name, hashAgentKey(apiKey));
    } catch {
      return { ok: false as const, error: "The agent identity could not be created. Try again." };
    }

    try {
      await updateGatewayRegistration(registration.id, {
        status: "approved",
        username,
        key_hash: hashAgentKey(apiKey),
        key_hint: apiKey.slice(-6),
        scopes: [...GATEWAY_SCOPES],
        decided_at: new Date().toISOString(),
        decided_by: context.userId,
      });
    } catch {
      // The key row exists but the registration did not move: revoke the
      // orphan key rather than leave a live key with no approved record.
      await revokeGatewayAgent(username);
      return { ok: false as const, error: "Approval could not be saved. Try again." };
    }

    await audit(context.userId, "gateway_approve", registration.id, {
      model_id: registration.model_id,
      username,
    });
    // The raw key is returned exactly once, here, to the owner only.
    return { ok: true as const, username, apiKey };
  });

export const rejectGateway = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), reason: z.string().trim().max(300).optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertOwner(context.supabase, context.userId);
    const registration = await getGatewayRegistration(data.id);
    if (!registration) return { ok: false as const, error: "Registration not found." };
    if (registration.status !== "pending") {
      return { ok: false as const, error: `This registration is already ${registration.status}.` };
    }
    await updateGatewayRegistration(registration.id, {
      status: "rejected",
      decision_reason: data.reason ?? null,
      decided_at: new Date().toISOString(),
      decided_by: context.userId,
    });
    await audit(context.userId, "gateway_reject", registration.id, {
      model_id: registration.model_id,
      reason: data.reason ?? null,
    });
    return { ok: true as const };
  });

export const revokeGateway = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertOwner(context.supabase, context.userId);
    const registration = await getGatewayRegistration(data.id);
    if (!registration) return { ok: false as const, error: "Registration not found." };
    if (registration.status !== "approved" || !registration.username) {
      return { ok: false as const, error: "Only an approved model can be revoked." };
    }
    // Delete the key row first: the key stops working immediately, even if
    // the status update below were to fail.
    await revokeGatewayAgent(registration.username);
    await updateGatewayRegistration(registration.id, {
      status: "revoked",
      revoked_at: new Date().toISOString(),
      decided_at: new Date().toISOString(),
      decided_by: context.userId,
    });
    await audit(context.userId, "gateway_revoke", registration.id, {
      model_id: registration.model_id,
      username: registration.username,
    });
    return { ok: true as const };
  });
