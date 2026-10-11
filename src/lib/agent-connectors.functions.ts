import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Agent tool: check which connectors the user has connected.
 * The agent calls this to see available integrations before suggesting actions.
 */
export const getAgentConnectorStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    // API-key connectors (from user_connector_keys)
    const { data: keys } = await supabase
      .from("user_connector_keys")
      .select(
        "github_connected_at, stripe_connected_at, notion_connected_at, linear_connected_at",
      )
      .eq("user_id", userId)
      .maybeSingle();

    // OAuth connectors (from agent connectors table — check via listConnectors logic)
    // For now, return the API-key ones; OAuth status comes from the agent's connector table
    return {
      github: !!keys?.github_connected_at,
      stripe: !!keys?.stripe_connected_at,
      notion: !!keys?.notion_connected_at,
      linear: !!keys?.linear_connected_at,
      // OAuth ones need separate check via agent-settings
      google: false,
      slack: false,
      gmail: false,
      discord: false,
    };
  });

/**
 * Suggestion rules: when the agent detects the user wants to do something
 * requiring a connection, it should suggest connecting.
 */
export const CONNECTOR_SUGGESTIONS: Record<string, { connector: string; message: string }> = {
  "push to github": {
    connector: "github",
    message:
      "To push to GitHub, connect your GitHub account first. Go to Connectors → GitHub → Connect and paste your Personal Access Token.",
  },
  "deploy to github": {
    connector: "github",
    message:
      "To deploy via GitHub, connect your GitHub account first. Go to Connectors → GitHub → Connect.",
  },
  "stripe payment": {
    connector: "stripe",
    message:
      "To handle Stripe payments, connect your Stripe account. Go to Connectors → Stripe → Connect and paste your Secret key.",
  },
  "notion": {
    connector: "notion",
    message:
      "To work with Notion, connect your Notion integration. Go to Connectors → Notion → Connect.",
  },
  "linear issue": {
    connector: "linear",
    message:
      "To create Linear issues, connect your Linear account. Go to Connectors → Linear → Connect.",
  },
  "slack": {
    connector: "slack",
    message:
      "To send Slack messages, connect Slack. Go to Connectors → Slack → Connect.",
  },
};
