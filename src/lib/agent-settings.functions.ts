import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

// ---- Agent config (General / Model / persona) ----

export const getAgentConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: agent, error } = await supabase
      .from("agents")
      .select(
        "id, name, description, instructions, status, personality, reasoning_level, created_at, updated_at",
      )
      .eq("id", data.agentId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!agent) throw new Error("Agent not found");
    return agent;
  });

export const updateAgentConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      agentId: string;
      name?: string;
      description?: string;
      instructions?: string;
      personality?: string;
      reasoning_level?: string;
      status?: string;
    }) =>
      z
        .object({
          agentId: z.string().uuid(),
          name: z.string().min(1).max(80).optional(),
          description: z.string().max(280).optional(),
          instructions: z.string().max(4000).optional(),
          personality: z
            .enum(["professional", "friendly", "concise", "playful"])
            .optional(),
          reasoning_level: z.enum(["basic", "advanced", "expert"]).optional(),
          status: z.enum(["active", "paused"]).optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { agentId, ...fields } = data;
    const patch = Object.fromEntries(
      Object.entries(fields).filter(([, v]) => v !== undefined),
    );
    const { error } = await supabase
      .from("agents")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", agentId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---- Agent secrets (encrypted server-side; values never returned to the client) ----

export const listAgentSecrets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows } = await supabase
      .from("agent_secrets")
      .select("id, secret_name, created_at")
      .eq("agent_id", data.agentId)
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    return rows ?? [];
  });

export const upsertAgentSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string; name: string; value: string }) =>
    z
      .object({
        agentId: z.string().uuid(),
        name: z
          .string()
          .min(1)
          .max(64)
          .regex(/^[A-Z0-9_]+$/, "Use UPPER_SNAKE_CASE"),
        value: z.string().min(1).max(4000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { encryptSecret } = await import("@/lib/provider-crypto.server");
    const encryptedValue = encryptSecret(data.value);
    const { data: existing } = await supabase
      .from("agent_secrets")
      .select("id")
      .eq("agent_id", data.agentId)
      .eq("user_id", userId)
      .eq("secret_name", data.name)
      .maybeSingle();

    if (existing) {
      const { error } = await supabase
        .from("agent_secrets")
        .update({ secret_value_encrypted: encryptedValue })
        .eq("id", existing.id)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
      return { ok: true, updated: true };
    }

    const { error } = await supabase.from("agent_secrets").insert({
      agent_id: data.agentId,
      user_id: userId,
      secret_name: data.name,
      secret_value_encrypted: encryptedValue,
    });
    if (error) throw new Error(error.message);
    return { ok: true, updated: false };
  });

export const deleteAgentSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { secretId: string }) =>
    z.object({ secretId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("agent_secrets")
      .delete()
      .eq("id", data.secretId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---- Connectors ----

export const listConnectors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { agentId: string }) =>
    z.object({ agentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows } = await supabase
      .from("agent_connectors")
      .select("id, connector_name, connector_type, status, connected_at, created_at")
      .eq("agent_id", data.agentId)
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    return rows ?? [];
  });

export const checkIntegrationHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const started = Date.now();
    const { error } = await context.supabase
      .from("agents")
      .select("id", { head: true, count: "exact" })
      .eq("user_id", context.userId);
    const configured = (name: string) => Boolean(process.env[name]);
    return {
      checkedAt: new Date().toISOString(),
      services: [
        {
          key: "backend",
          name: "Black Whole Cloud",
          status: error ? "error" : "connected",
          detail: error ? "Backend check failed" : `Auth and data online · ${Date.now() - started}ms`,
        },
        {
          key: "ai",
          name: "Black Whole",
          status: configured("LOVABLE_API_KEY") ? "connected" : "action_required",
          detail: configured("LOVABLE_API_KEY") ? "AI gateway ready" : "AI gateway needs configuration",
        },
        {
          key: "search",
          name: "Web research",
          status: configured("TAVILY_API_KEY") ? "connected" : "action_required",
          detail: configured("TAVILY_API_KEY") ? "Live search ready" : "Search connector needs configuration",
        },
        {
          key: "payments",
          name: "Stripe payments",
          status: configured("STRIPE_WEBHOOK_SECRET") ? "connected" : "action_required",
          detail: configured("STRIPE_WEBHOOK_SECRET") ? "Webhook verification ready" : "Webhook secret needs configuration",
        },
      ],
    };
  });

export const setConnectorStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      agentId: string;
      connectorName: string;
      connectorType: string;
      status: "connected" | "disconnected";
    }) =>
      z
        .object({
          agentId: z.string().uuid(),
          connectorName: z.string().min(1).max(64),
          connectorType: z.string().min(1).max(32),
          status: z.enum(["connected", "disconnected"]),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: existing } = await supabase
      .from("agent_connectors")
      .select("id")
      .eq("agent_id", data.agentId)
      .eq("user_id", userId)
      .eq("connector_name", data.connectorName)
      .maybeSingle();

    const connected = data.status === "connected";
    if (existing) {
      const { error } = await supabase
        .from("agent_connectors")
        .update({
          status: data.status,
          connected_at: connected ? new Date().toISOString() : null,
        })
        .eq("id", existing.id)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    const { error } = await supabase.from("agent_connectors").insert({
      agent_id: data.agentId,
      user_id: userId,
      connector_name: data.connectorName,
      connector_type: data.connectorType,
      status: data.status,
      connected_at: connected ? new Date().toISOString() : null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
