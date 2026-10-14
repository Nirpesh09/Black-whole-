/**
 * Server functions for the expanded integration catalog: save an API key
 * (encrypted), disconnect, and read connection status. Client-safe — the
 * plain key never leaves the server.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { INTEGRATIONS, integrationById } from "@/lib/integration-catalog";

export type IntegrationStatus = {
  connected: boolean;
  label: string | null;
};

/** Snapshot of the user's api_key integrations from user_integration_keys. */
async function readIntegrationStatus(userId: string): Promise<Record<string, IntegrationStatus>> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const out: Record<string, IntegrationStatus> = {};
  for (const i of INTEGRATIONS) out[i.id] = { connected: false, label: null };
  try {
    const { data } = await supabaseAdmin
      .from("user_integration_keys")
      .select("provider, label")
      .eq("user_id", userId);
    for (const row of (data ?? []) as { provider: string; label: string | null }[]) {
      if (integrationById(row.provider)) {
        out[row.provider] = { connected: true, label: row.label ?? null };
      }
    }
  } catch {
    /* table may not exist yet — everything shows disconnected */
  }
  return out;
}

export const getIntegrationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => readIntegrationStatus(context.userId));

const saveSchema = z.object({
  provider: z.string().min(1).max(60),
  key: z.string().min(8).max(2000),
  label: z.string().max(120).optional().nullable(),
});

export const saveIntegrationKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => saveSchema.parse(input))
  .handler(async ({ data, context }) => {
    const def = integrationById(data.provider);
    if (!def) return { ok: false, error: "Unknown integration." };
    if (def.kind !== "api_key") return { ok: false, error: "This integration uses one-click OAuth." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { encryptConnectorKey } = await import("@/lib/connector-crypto.server");
    const { error } = await supabaseAdmin
      .from("user_integration_keys")
      .upsert(
        {
          user_id: context.userId,
          provider: data.provider,
          label: data.label?.trim() || null,
          key_encrypted: encryptConnectorKey(data.key.trim()),
        },
        { onConflict: "user_id,provider" },
      );
    if (error) return { ok: false, error: "Could not save the key. Try again." };
    return { ok: true as const };
  });

const delSchema = z.object({ provider: z.string().min(1).max(60) });

export const disconnectIntegration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => delSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("user_integration_keys")
      .delete()
      .eq("user_id", context.userId)
      .eq("provider", data.provider);
    return { ok: true as const };
  });
