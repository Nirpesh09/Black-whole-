/**
 * Server-only: one snapshot of the services a user has actually connected.
 * Read by the build-chat system prompt (agent awareness) and by the
 * client-safe wrapper in agent-connectors.functions.ts.
 */

import type { ConnectionSnapshot } from "./agent-connectors.functions";

export type { ConnectionSnapshot };

const present = (v: unknown): boolean => typeof v === "string" && v.length > 8;

export async function getConnectionSnapshot(userId: string): Promise<ConnectionSnapshot> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // One-click OAuth connection (github_connections, service-role only).
  let connected = false;
  let username: string | null = null;
  try {
    const { data: gh } = await supabaseAdmin
      .from("github_connections")
      .select("username")
      .eq("user_id", userId)
      .maybeSingle();
    if (gh) {
      connected = true;
      username = gh.username ?? null;
    }
  } catch {
    /* table may not exist yet — fall through to BYOK */
  }

  // BYOK personal access tokens (user_connector_keys).
  try {
    const { data: keys } = await supabaseAdmin
      .from("user_connector_keys")
      .select("github_token, github_username, stripe_key, notion_token, linear_key")
      .eq("user_id", userId)
      .maybeSingle();
    if (!connected && present(keys?.github_token)) {
      connected = true;
      username = keys?.github_username ?? username;
    }
    return {
      github: { connected, username },
      stripe: present(keys?.stripe_key),
      notion: present(keys?.notion_token),
      linear: present(keys?.linear_key),
    };
  } catch {
    return { github: { connected, username }, stripe: false, notion: false, linear: false };
  }
}
