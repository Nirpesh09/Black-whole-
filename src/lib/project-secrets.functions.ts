import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { encryptConnectorKey } from "./connector-crypto.server";

const keySchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, "Key must be a valid env var name (letters, digits, underscores)");

const projectSchema = z.object({ projectId: z.string().uuid() });

/** Verify the project belongs to the caller. */
async function assertProjectOwner(supabase: any, userId: string, projectId: string) {
  const { data, error } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Project not found");
}

// ─── Secrets (encrypted at rest) ────────────────────────────────────────────

export const listSecrets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => projectSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertProjectOwner(supabase, userId, data.projectId);
    const { data: rows, error } = await supabase
      .from("project_secrets")
      .select("id, key, created_at, updated_at")
      .eq("project_id", data.projectId)
      .order("key");
    if (error) throw new Error(error.message);
    return { secrets: rows ?? [] };
  });

export const addSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; key: string; value: string }) =>
    z.object({ projectId: z.string().uuid(), key: keySchema, value: z.string().min(1).max(8192) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertProjectOwner(supabase, userId, data.projectId);
    const { error } = await supabase.from("project_secrets").upsert(
      {
        project_id: data.projectId,
        user_id: userId,
        key: data.key,
        encrypted_value: encryptConnectorKey(data.value),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "project_id,key" },
    );
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const updateSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; value: string }) =>
    z.object({ id: z.string().uuid(), value: z.string().min(1).max(8192) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("project_secrets")
      .update({ encrypted_value: encryptConnectorKey(data.value), updated_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const deleteSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("project_secrets")
      .delete()
      .eq("id", data.id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

// ─── Configs (non-sensitive, values visible) ────────────────────────────────

export const listConfigs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => projectSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertProjectOwner(supabase, userId, data.projectId);
    const { data: rows, error } = await supabase
      .from("project_configs")
      .select("id, key, value, created_at, updated_at")
      .eq("project_id", data.projectId)
      .order("key");
    if (error) throw new Error(error.message);
    return { configs: rows ?? [] };
  });

export const upsertConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; key: string; value: string }) =>
    z.object({ projectId: z.string().uuid(), key: keySchema, value: z.string().max(8192) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertProjectOwner(supabase, userId, data.projectId);
    const { error } = await supabase.from("project_configs").upsert(
      {
        project_id: data.projectId,
        user_id: userId,
        key: data.key,
        value: data.value,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "project_id,key" },
    );
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const deleteConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("project_configs")
      .delete()
      .eq("id", data.id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

// ─── Secrets injected into the agent build context ──────────────────────────
// Returns key names only (never values) so the agent knows what's available.
export const getProjectEnvKeys = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => projectSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertProjectOwner(supabase, userId, data.projectId);
    const [s, c] = await Promise.all([
      supabase.from("project_secrets").select("key").eq("project_id", data.projectId),
      supabase.from("project_configs").select("key, value").eq("project_id", data.projectId),
    ]);
    if (s.error) throw new Error(s.error.message);
    if (c.error) throw new Error(c.error.message);
    return {
      secretKeys: (s.data ?? []).map((r: { key: string }) => r.key),
      configs: (c.data ?? []) as { key: string; value: string }[],
    };
  });
