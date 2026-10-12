import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
/** What the user has actually connected. Client-safe: never includes tokens. */
export type ConnectionSnapshot = {
  github: { connected: boolean; username: string | null };
  stripe: boolean;
  notion: boolean;
  linear: boolean;
};

/**
 * The single source of truth the UI and the agent both read: which services
 * the signed-in user has ACTUALLY connected (one-click GitHub OAuth or a
 * verified BYOK key). Never returns tokens.
 */
export const getAgentConnections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getConnectionSnapshot } = await import("@/lib/agent-connections.server");
    return getConnectionSnapshot(context.userId);
  });

/* ---------------- shared, dependency-free detection helpers ---------------- */

export const CONNECTOR_META: Record<string, { label: string; emoji: string; action: string }> = {
  github: { label: "GitHub", emoji: "🐙", action: "sync or deploy this to a repo" },
  stripe: { label: "Stripe", emoji: "💳", action: "take live payments" },
  notion: { label: "Notion", emoji: "📝", action: "work with your Notion pages" },
  linear: { label: "Linear", emoji: "📐", action: "create or track Linear issues" },
};

const NEEDS: { provider: string; words: RegExp }[] = [
  { provider: "github", words: /github|\brepos?\b|pull request/i },
  { provider: "stripe", words: /stripe|payment|checkout|subscription/i },
  { provider: "notion", words: /notion/i },
  { provider: "linear", words: /\blinear\b/i },
];

/** Which connectors a piece of run text (plan, tasks, replies) seems to need. */
export function detectConnectorNeeds(text: string): string[] {
  const found = new Set<string>();
  if (!text) return [];
  for (const n of NEEDS) if (n.words.test(text)) found.add(n.provider);
  return [...found];
}

/** Needs minus what the user already has connected. */
export function missingConnectors(text: string, snap: ConnectionSnapshot): string[] {
  return detectConnectorNeeds(text).filter((p) => {
    if (p === "github") return !snap.github.connected;
    if (p === "stripe") return !snap.stripe;
    if (p === "notion") return !snap.notion;
    if (p === "linear") return !snap.linear;
    return false;
  });
}
