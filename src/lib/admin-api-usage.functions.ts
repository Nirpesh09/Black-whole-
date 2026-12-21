// Admin API-usage server functions (owner/admin only).
//
// Two honest data sources, never invented numbers:
//  1. House provider pools — live configuration + live cooldown state from
//     the AI router (poolHealth). None of these providers exposes a
//     "remaining quota" endpoint, so the page shows status instead of a
//     fake remaining number, with a dashboard link where one exists.
//  2. The admin's own connected provider keys (BYOK) — real usage comes
//     from each provider's own usage endpoint via the existing
//     fetchProviderUsage (OpenRouter, DeepSeek) or its dashboard link.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { assertAdmin } from "./admin.server";

export type PoolApiRow = {
  id: string;
  label: string;
  configured: boolean;
  coolingDown: boolean;
  health: "healthy" | "unknown" | "failed" | "cooling-down" | "unsupported" | "not-configured";
  checkedAt?: number;
  toolCapable?: boolean;
  /** Route classes this pool serves, e.g. ["build","edit"]. */
  serves: string[];
  /** Provider dashboard URL, "" when none is on file. */
  dashboard: string;
  /** Why no live "remaining" number is shown for this provider. */
  remainingNote: string;
  note?: string;
};

const POOL_META: Record<
  string,
  { serves: string[]; dashboard: string; remainingNote: string }
> = {
  glm: {
    serves: ["build", "edit", "ask"],
    dashboard: "https://z.ai",
    remainingNote: "Z.ai exposes no remaining-quota API — quota is tracked in your Z.ai dashboard.",
  },
  xkiro: {
    serves: ["build", "edit", "ask"],
    dashboard: "",
    remainingNote: "xKiro exposes no remaining-quota API.",
  },
  llm7: {
    serves: ["build", "ask"],
    dashboard: "",
    remainingNote: "LLM7 exposes no remaining-quota API.",
  },
  dahl: {
    serves: ["build"],
    dashboard: "",
    remainingNote: "DAHL exposes no remaining-quota API.",
  },
  apmix: {
    serves: ["build"],
    dashboard: "",
    remainingNote: "apmix exposes no remaining-quota API.",
  },
  cloudflare: {
    serves: ["build", "ask"],
    dashboard: "https://dash.cloudflare.com",
    remainingNote: "Cloudflare exposes no remaining-quota API — usage is in your Cloudflare dashboard.",
  },
  agentrouter: {
    serves: ["deep"],
    dashboard: "https://agentrouter.org",
    remainingNote: "AgentRouter is prepaid credit — the balance lives in your AgentRouter dashboard, not via API.",
  },
};

export const getAdminApiUsage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    // Dynamic import: ai-router.server is server-only and must not leak
    // into the client bundle.
    const { poolHealth, providerHealthSnapshot, routeRequest } = await import("./ai-router.server");
    const { hydratePoolKeys } = await import("./ai-pool-keys.server");
    const { loadPersistedHealth } = await import("./ai-health.server");
    const { sharedProviderCandidates } = await import("./shared-provider-router.server");
    const { rankProviders } = await import("./best-provider.server");
    await hydratePoolKeys().catch(() => null);
    await loadPersistedHealth().catch(() => null);
    const snapshot = providerHealthSnapshot();
    const autoBuild = routeRequest({ prompt: "Build an application", hasFiles: false, priorTurns: 0, access: { isPro: true, isPremium: true, isOwner: true } });
    const eligible = rankProviders(sharedProviderCandidates(autoBuild.chain), snapshot, "build");
    const outage = eligible.length > 0 && eligible.every((p) => !p.selectable);
    const ranked = rankProviders(sharedProviderCandidates(poolHealth().map((p) => p.id)), snapshot, "build");
    const status = new Map(ranked.map((p) => [p.id, p.tier]));
    const pools: PoolApiRow[] = poolHealth().map((p) => {
      const meta = POOL_META[p.id];
      return {
        id: p.id,
        label: p.label,
        configured: p.configured,
        coolingDown: p.coolingDown,
        health: status.get(p.id) ?? "unknown",
        checkedAt: snapshot[p.id]?.at,
        toolCapable: snapshot[p.id]?.toolCapable,
        serves: meta?.serves ?? [],
        dashboard: meta?.dashboard ?? "",
        remainingNote: meta?.remainingNote ?? p.note ?? "No usage endpoint.",
        note: p.note,
      };
    });
    return { pools, outage };
  });

export type UserActivity = {
  userId: string;
  projects: number;
  runs: number;
  lastRunAt: string | null;
  lastRunStatus: string | null;
};

const activityInput = z.object({
  userIds: z.array(z.string().uuid()).max(100),
});

/**
 * Per-user build activity for the admin Users page: project count and
 * agent-run count / last run, read with the pinned service-role client
 * (bypasses RLS; admin-only).
 */
export const getUserActivityStats = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => activityInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const ids = data.userIds;
    const out: Record<string, UserActivity> = {};
    for (const id of ids) {
      out[id] = { userId: id, projects: 0, runs: 0, lastRunAt: null, lastRunStatus: null };
    }
    if (ids.length === 0) return out;

    const { data: prows } = await supabaseAdmin
      .from("projects")
      .select("user_id")
      .in("user_id", ids)
      .limit(5000);
    for (const r of (prows ?? []) as Array<{ user_id: string }>) {
      if (out[r.user_id]) out[r.user_id].projects += 1;
    }

    const { data: rrows } = await supabaseAdmin
      .from("agent_runs")
      .select("user_id, status, created_at")
      .in("user_id", ids)
      .order("created_at", { ascending: false })
      .limit(2000);
    const seen = new Set<string>();
    for (const r of (rrows ?? []) as Array<{
      user_id: string;
      status: string;
      created_at: string;
    }>) {
      const a = out[r.user_id];
      if (!a) continue;
      a.runs += 1;
      if (!seen.has(r.user_id)) {
        seen.add(r.user_id);
        a.lastRunAt = r.created_at;
        a.lastRunStatus = r.status;
      }
    }
    return out;
  });
