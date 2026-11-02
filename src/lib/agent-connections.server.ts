/**
 * Server-only: one snapshot of the services a user has actually connected.
 * Read by the build-chat system prompt (agent awareness) and by the
 * client-safe wrapper in agent-connectors.functions.ts.
 */

import type { ConnectionSnapshot } from "./agent-connectors.functions";
import { telegramLinks } from "./telegram-links.server";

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

  // The expanded integration catalog (user_integration_keys, encrypted).
  const integrations: Record<string, boolean> = {};
  try {
    const { data: rows } = await supabaseAdmin
      .from("user_integration_keys")
      .select("provider")
      .eq("user_id", userId);
    for (const r of (rows ?? []) as { provider: string }[]) integrations[r.provider] = true;
  } catch {
    /* table may not exist yet */
  }

  // BYOK personal access tokens (user_connector_keys).
  let stripe = false;
  let notion = false;
  let linear = false;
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
    stripe = present(keys?.stripe_key) || !!integrations.stripe;
    notion = present(keys?.notion_token) || !!integrations.notion;
    linear = present(keys?.linear_key) || !!integrations.linear;
  } catch {
    /* fall back to the catalog flags below */
    stripe = !!integrations.stripe;
    notion = !!integrations.notion;
    linear = !!integrations.linear;
  }

  // Telegram link (telegram_links table) — the Superagent Telegram bridge.
  let telegram: { connected: boolean; username: string | null } = {
    connected: false,
    username: null,
  };
  try {
    const { data: tg } = await telegramLinks(supabaseAdmin)
      .select("telegram_chat_id, telegram_username, telegram_name")
      .eq("user_id", userId)
      .maybeSingle();
    if (tg?.telegram_chat_id) {
      telegram = {
        connected: true,
        username: (tg.telegram_username as string | null) || (tg.telegram_name as string | null),
      };
    }
  } catch {
    /* table may not exist yet */
  }

  return { github: { connected, username }, stripe, notion, linear, integrations, telegram };
}
