import type { Database } from "@/integrations/supabase/types";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { encryptConnectorKey } from "./connector-crypto.server";

type ConnectorId = "github" | "stripe" | "notion" | "linear";

const connectorSchema = z.object({
  connector: z.enum(["github", "stripe", "notion", "linear"]),
  key: z.string().min(10).max(500),
});

async function testConnectorKey(
  connector: ConnectorId,
  key: string,
): Promise<{ ok: boolean; username?: string; error?: string }> {
  try {
    switch (connector) {
      case "github": {
        const res = await fetch("https://api.github.com/user", {
          headers: {
            Authorization: `Bearer ${key}`,
            Accept: "application/vnd.github+json",
            "User-Agent": "BlackWhole-Connectors",
          },
        });
        if (!res.ok) {
          return { ok: false, error: "Invalid GitHub token" };
        }
        const data = (await res.json()) as { login?: string };
        return { ok: true, username: data.login };
      }
      case "stripe": {
        const res = await fetch("https://api.stripe.com/v1/account", {
          headers: { Authorization: `Bearer ${key}` },
        });
        if (!res.ok) {
          return { ok: false, error: "Invalid Stripe key" };
        }
        return { ok: true };
      }
      case "notion": {
        const res = await fetch("https://api.notion.com/v1/users/me", {
          headers: {
            Authorization: `Bearer ${key}`,
            "Notion-Version": "2022-06-28",
          },
        });
        if (!res.ok) {
          return { ok: false, error: "Invalid Notion token" };
        }
        return { ok: true };
      }
      case "linear": {
        const res = await fetch("https://api.linear.app/graphql", {
          method: "POST",
          headers: {
            Authorization: key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ query: "{ viewer { name } }" }),
        });
        if (!res.ok) {
          return { ok: false, error: "Invalid Linear key" };
        }
        const data = (await res.json()) as { data?: { viewer?: { name?: string } } };
        if (!data.data?.viewer) {
          return { ok: false, error: "Invalid Linear key" };
        }
        return { ok: true, username: data.data.viewer.name };
      }
    }
  } catch {
    return { ok: false, error: "Connection test failed — check your network" };
  }
}

export const connectConnector = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { connector: string; key: string }) => connectorSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { connector, key } = data;

    // Test the key with a real API call before saving
    const test = await testConnectorKey(connector, key.trim());
    if (!test.ok) {
      throw new Error(test.error || "Invalid key");
    }

    const tokenCol = `${connector}_token` as const;
    const timeCol = `${connector}_connected_at` as const;
    // Map connector to actual column names
    const cols: Record<ConnectorId, { token: string; time: string }> = {
      github: { token: "github_token", time: "github_connected_at" },
      stripe: { token: "stripe_key", time: "stripe_connected_at" },
      notion: { token: "notion_token", time: "notion_connected_at" },
      linear: { token: "linear_key", time: "linear_connected_at" },
    };
    const c = cols[connector];
    const upsert: Database["public"]["Tables"]["user_connector_keys"]["Insert"] = {
      user_id: userId,
      // Encrypt at rest — never store plaintext API keys
      [c.token]: encryptConnectorKey(key.trim()),
      [c.time]: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    if (connector === "github" && test.username) {
      upsert.github_username = test.username;
    }

    const { error } = await supabase
      .from("user_connector_keys")
      .upsert(upsert, { onConflict: "user_id" });
    if (error) throw new Error(error.message);

    return { ok: true, username: test.username };
  });

export const disconnectConnector = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { connector: string }) =>
    z.object({ connector: z.enum(["github", "stripe", "notion", "linear"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const cols: Record<string, { token: string; time: string }> = {
      github: { token: "github_token", time: "github_connected_at" },
      stripe: { token: "stripe_key", time: "stripe_connected_at" },
      notion: { token: "notion_token", time: "notion_connected_at" },
      linear: { token: "linear_key", time: "linear_connected_at" },
    };
    const c = cols[data.connector];
    const patch: Database["public"]["Tables"]["user_connector_keys"]["Update"] = {
      [c.token]: null,
      [c.time]: null,
      updated_at: new Date().toISOString(),
    };
    if (data.connector === "github") patch.github_username = null;

    const { error } = await supabase
      .from("user_connector_keys")
      .update(patch)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getConnectorStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("user_connector_keys")
      .select(
        "github_connected_at, github_username, stripe_connected_at, notion_connected_at, linear_connected_at",
      )
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return {
      github: !!data?.github_connected_at,
      githubUsername: data?.github_username ?? null,
      stripe: !!data?.stripe_connected_at,
      notion: !!data?.notion_connected_at,
      linear: !!data?.linear_connected_at,
    };
  });
