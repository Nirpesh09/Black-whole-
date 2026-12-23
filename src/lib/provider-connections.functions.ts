import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * BYOK provider connections.
 *
 * Keys are encrypted with AES-256-GCM before they ever reach the database and
 * are never returned to the browser — only a 4-character hint, the real model
 * list the provider returned, and the real verification result.
 */

export const listProviderConnections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data } = await supabase
      .from("user_provider_connections")
      .select(
        "id, provider, label, base_url, api_format, key_hint, verified_at, last_error, available_models, usage, updated_at",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    return data ?? [];
  });

const connectSchema = z.object({
  provider: z.string().min(1).max(40),
  apiKey: z.string().min(8).max(4000),
  label: z.string().max(60).nullable().optional(),
  baseUrl: z.string().url().max(300).nullable().optional(),
  apiFormat: z.enum(["openai", "anthropic", "google", "bedrock", "custom"]).optional(),
  /** Manual model id override — custom OpenAI-compatible endpoints only. */
  modelId: z.string().max(200).nullable().optional(),
});

/** Verifies the key with a REAL provider request, then stores it encrypted. */
export const connectProvider = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof connectSchema>) => connectSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { verifyProvider, approvedProviderConfig } = await import("./providers.server");
    const { encryptSecret, keyHint } = await import("./provider-crypto.server");

    const approved = approvedProviderConfig(data.provider, data.baseUrl, data.apiFormat);
    if (!approved)
      return { ok: false as const, error: "Use a supported provider and its official endpoint." };
    const { format, base: baseUrl } = approved;

    const result = await verifyProvider({
      provider: data.provider,
      apiKey: data.apiKey,
      baseUrl: baseUrl ?? undefined,
      format,
      modelId: data.modelId?.trim() || undefined,
    });

    if (!result.ok) {
      // A failed test is never stored as a working connection.
      return { ok: false as const, error: result.error };
    }

    const row = {
      user_id: userId,
      provider: data.provider,
      label: data.label ?? null,
      base_url: baseUrl,
      api_format: format,
      encrypted_key: encryptSecret(data.apiKey),
      key_hint: keyHint(data.apiKey),
      verified_at: new Date().toISOString(),
      last_error: null,
      available_models: result.models.slice(0, 400),
      updated_at: new Date().toISOString(),
    };

    const labelFilter = data.label ?? null;
    const existingQuery = supabase
      .from("user_provider_connections")
      .select("id")
      .eq("user_id", userId)
      .eq("provider", data.provider);
    const { data: existing } = await (
      labelFilter === null
        ? existingQuery.is("label", null)
        : existingQuery.eq("label", labelFilter)
    ).maybeSingle();

    if (existing) {
      const { error } = await supabase
        .from("user_provider_connections")
        .update(row)
        .eq("id", existing.id)
        .eq("user_id", userId);
      if (error) return { ok: false as const, error: error.message };
    } else {
      const { error } = await supabase.from("user_provider_connections").insert(row);
      if (error) return { ok: false as const, error: error.message };
    }

    return { ok: true as const, models: result.models.length };
  });

export const disconnectProvider = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("user_provider_connections")
      .delete()
      .eq("id", data.id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Reads the provider's REAL usage endpoint, or returns its dashboard link. */
export const refreshProviderUsage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row } = await supabase
      .from("user_provider_connections")
      .select("id, provider, base_url, encrypted_key")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!row) throw new Error("Connection not found");

    const { decryptSecret } = await import("./provider-crypto.server");
    const { fetchProviderUsage } = await import("./providers.server");
    const usage = await fetchProviderUsage({
      provider: row.provider,
      apiKey: decryptSecret(row.encrypted_key),
      baseUrl: row.base_url ?? undefined,
    });
    await supabase
      .from("user_provider_connections")
      .update({ usage: usage ?? null, updated_at: new Date().toISOString() })
      .eq("id", row.id)
      .eq("user_id", userId);
    return usage;
  });

/** Re-runs the provider's real model listing and replaces the stored list. */
export const refreshProviderModels = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row } = await supabase
      .from("user_provider_connections")
      .select("id, provider, base_url, api_format, encrypted_key")
      .eq("id", data.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!row) throw new Error("Connection not found");

    const { decryptSecret } = await import("./provider-crypto.server");
    const { verifyProvider } = await import("./providers.server");
    const rawFormat = row.api_format as
      | "openai"
      | "anthropic"
      | "google"
      | "bedrock"
      | "custom"
      | null;
    const result = await verifyProvider({
      provider: row.provider,
      apiKey: decryptSecret(row.encrypted_key),
      baseUrl: row.base_url ?? undefined,
      format: rawFormat === "custom" ? "openai" : (rawFormat ?? undefined),
    });
    if (!result.ok) {
      await supabase
        .from("user_provider_connections")
        .update({ last_error: result.error, updated_at: new Date().toISOString() })
        .eq("id", row.id)
        .eq("user_id", userId);
      return { ok: false as const, error: result.error };
    }
    const { error } = await supabase
      .from("user_provider_connections")
      .update({
        available_models: result.models.slice(0, 400),
        verified_at: new Date().toISOString(),
        last_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true as const, models: result.models.length };
  });

/**
 * BYOK opt-in (Settings → AI Providers → Advanced). Default OFF: builds are
 * served by Black Whole's routed capacity and charged in build credits.
 * When ON, a run naming one of the user's connections runs on their key
 * and is never charged. Read/written through the user's own profile row.
 */
export const getByokPreference = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data } = await supabase
      .from("profiles")
      .select("byok_enabled")
      .eq("id", userId)
      .maybeSingle();
    return {
      enabled: (data as { byok_enabled?: boolean } | null)?.byok_enabled === true,
    };
  });

export const setByokPreference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { enabled: boolean }) => z.object({ enabled: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("profiles")
      .update({ byok_enabled: data.enabled } as never)
      .eq("id", userId);
    if (error) throw new Error(error.message);
    return { enabled: data.enabled };
  });
