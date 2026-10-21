import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "./admin.server";

/**
 * F2 — live system health. Every number below is a real aggregate query against
 * real rows. Nothing is estimated, seeded or hardcoded; where a metric cannot be
 * computed from real data it is returned as null and rendered as "no data".
 */

export type SystemHealth = {
  generatedAt: string;
  activeNow: number;
  activeToday: number;
  signupsToday: number;
  signupsWeek: number;
  totalUsers: number;
  proUsers: number;
  projects: number;
  builtProjects: number;
  buildSuccessRate: number | null;
  avgBuildSeconds: number | null;
  publishedProjects: number;
  vercelAttempts: number;
  vercelSuccessRate: number | null;
  aiErrorRate: number | null;
  aiCalls24h: number;
  rows: { table: string; count: number }[];
};

export type PoolHealthRow = {
  id: string;
  label: string;
  configured: boolean;
  coolingDown: boolean;
  note?: string;
};

/** Shared-pool status for the admin console: which pools are configured
 *  (secret present) and which are in router cooldown after failures. */
export const getPoolHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PoolHealthRow[]> => {
    await assertAdmin(context.supabase, context.userId);
    const { poolHealth } = await import("@/lib/ai-router.server");
    return poolHealth();
  });

const since = (ms: number) => new Date(Date.now() - ms).toISOString();

export const getSystemHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SystemHealth> => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const dayAgo = since(24 * 3600_000);
    const weekAgo = since(7 * 24 * 3600_000);
    const fifteenMin = since(15 * 60_000);

    const count = async (
      table:
        | "projects"
        | "messages"
        | "credit_ledger"
        | "activity_log"
        | "agent_action_log"
        | "user_behavior_events"
        | "project_checkpoints"
        | "profiles"
        | "subscriptions",
      apply?: (q: never) => never,
    ) => {
      let q = supabaseAdmin.from(table).select("id", { count: "exact", head: true });
      if (apply) q = (apply as unknown as (x: typeof q) => typeof q)(q);
      const { count: c } = await q;
      return c ?? 0;
    };

    const [{ data: users }, { data: recentActivity }, { data: projects }, { data: subs }] =
      await Promise.all([
        supabaseAdmin.auth.admin.listUsers({ perPage: 1000 }),
        supabaseAdmin
          .from("activity_log")
          .select("user_id, success, created_at, action_type")
          .gte("created_at", dayAgo)
          .limit(5000),
        supabaseAdmin
          .from("projects")
          .select("id, status, published, vercel_state, created_at, updated_at")
          .limit(5000),
        supabaseAdmin.from("subscriptions").select("user_id, status").limit(5000),
      ]);

    const allUsers = users?.users ?? [];
    const todayStart = new Date().toISOString().slice(0, 10);

    const activeNow = new Set(
      (recentActivity ?? []).filter((a) => a.created_at >= fifteenMin).map((a) => a.user_id),
    ).size;
    const activeToday = new Set((recentActivity ?? []).map((a) => a.user_id)).size;

    const proj = projects ?? [];
    const built = proj.filter((p) => p.status === "built").length;
    const failed = proj.filter((p) => p.status === "error" || p.status === "failed").length;
    const finished = built + failed;
    const durations = proj
      .filter((p) => p.status === "built" && p.created_at && p.updated_at)
      .map((p) => (new Date(p.updated_at).getTime() - new Date(p.created_at).getTime()) / 1000)
      .filter((s) => s > 0 && s < 3600);

    const vercelAttempts = proj.filter((p) => !!p.vercel_state).length;
    const vercelReady = proj.filter((p) => p.vercel_state === "READY").length;

    const aiRows = (recentActivity ?? []).filter((a) => a.action_type?.startsWith("ai"));
    const aiErrors = aiRows.filter((a) => a.success === false).length;

    const tables = await Promise.all(
      (
        [
          "projects",
          "messages",
          "credit_ledger",
          "activity_log",
          "user_behavior_events",
          "project_checkpoints",
        ] as const
      ).map(async (t) => ({ table: t, count: await count(t) })),
    );

    return {
      generatedAt: new Date().toISOString(),
      activeNow,
      activeToday,
      signupsToday: allUsers.filter((u) => (u.created_at ?? "").slice(0, 10) === todayStart).length,
      signupsWeek: allUsers.filter((u) => (u.created_at ?? "") >= weekAgo).length,
      totalUsers: allUsers.length,
      proUsers: (subs ?? []).filter((s) => s.status === "pro" || s.status === "active").length,
      projects: proj.length,
      builtProjects: built,
      buildSuccessRate: finished ? Math.round((built / finished) * 100) : null,
      avgBuildSeconds: durations.length
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : null,
      publishedProjects: proj.filter((p) => p.published).length,
      vercelAttempts,
      vercelSuccessRate: vercelAttempts ? Math.round((vercelReady / vercelAttempts) * 100) : null,
      aiErrorRate: aiRows.length ? Math.round((aiErrors / aiRows.length) * 100) : null,
      aiCalls24h: aiRows.length,
      rows: tables,
    };
  });

export type UserDetail = {
  id: string;
  email: string;
  displayName: string | null;
  createdAt: string | null;
  lastActive: string | null;
  plan: string;
  credits: number;
  projects: number;
  checkpoints: number;
  referralSource: string | null;
  devices: { label: string | null; ip: string | null; country: string | null; at: string }[];
  timeline: { at: string; type: string; target: string | null }[];
};

/** F1 — real per-user detail, assembled from real rows only. */
export const getUserDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<UserDetail> => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const id = data.userId;

    const [
      { data: authUser },
      { data: profile },
      { data: credits },
      { data: sub },
      { count: projectCount },
      { count: checkpointCount },
      { data: behavior },
      { data: activity },
      { data: devices },
    ] = await Promise.all([
      supabaseAdmin.auth.admin.getUserById(id),
      supabaseAdmin
        .from("profiles")
        .select("display_name, plan, referral_source, referral_source_other, last_active_on")
        .eq("id", id)
        .maybeSingle(),
      supabaseAdmin.from("credits").select("balance").eq("user_id", id).maybeSingle(),
      supabaseAdmin.from("subscriptions").select("status, plan").eq("user_id", id).maybeSingle(),
      supabaseAdmin.from("projects").select("id", { count: "exact", head: true }).eq("user_id", id),
      supabaseAdmin
        .from("project_checkpoints")
        .select("id", { count: "exact", head: true })
        .eq("user_id", id),
      supabaseAdmin
        .from("user_behavior_events")
        .select("created_at, event_type, event_target")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .limit(40),
      supabaseAdmin
        .from("activity_log")
        .select("created_at, action_type, user_agent")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .limit(40),
      supabaseAdmin
        .from("admin_known_devices")
        .select("label, ip, country, last_seen")
        .eq("user_id", id)
        .order("last_seen", { ascending: false }),
    ]);

    const timeline = [
      ...(behavior ?? []).map((b) => ({
        at: b.created_at,
        type: b.event_type,
        target: b.event_target,
      })),
      ...(activity ?? []).map((a) => ({
        at: a.created_at,
        type: a.action_type,
        target: a.user_agent ?? null,
      })),
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 50);

    return {
      id,
      email: authUser?.user?.email ?? "(unknown)",
      displayName: profile?.display_name ?? null,
      createdAt: authUser?.user?.created_at ?? null,
      lastActive: authUser?.user?.last_sign_in_at ?? profile?.last_active_on ?? null,
      plan: sub?.status === "pro" || sub?.status === "active" ? (sub.plan ?? "pro") : (profile?.plan ?? "free"),
      credits: credits?.balance ?? 0,
      projects: projectCount ?? 0,
      checkpoints: checkpointCount ?? 0,
      referralSource: profile?.referral_source_other ?? profile?.referral_source ?? null,
      devices: (devices ?? []).map((d) => ({
        label: d.label,
        ip: d.ip,
        country: d.country,
        at: d.last_seen,
      })),
      timeline,
    };
  });
