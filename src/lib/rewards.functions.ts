// Badges, admin broadcasts and the changelog bell.
// Everything here reads REAL user data — badges are only awarded when the
// requirement is genuinely met by rows that already exist in the database.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { dailyStreak, missions, progressFor, descriptions } from "./badge-missions";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { canListBadge } from "./badge-visibility";
import { assertAdmin } from "./admin.server";

export type BadgeRow = {
  id: string;
  key: string;
  name: string;
  description: string;
  tier: string;
  requirement_type: string;
  requirement_value: number;
  sort_order: number;
};

export type BadgeState = {
  badge: BadgeRow;
  earned: boolean;
  earnedAt: string | null;
  progress: number;
  target: number;
};

/** Accounts created before the emailed-code step count as verified. */
const EMAIL_CODE_STEP_STARTED = Date.parse("2026-10-10T00:00:00Z");

/** Mailbox ownership needs server-held proof, never the confirmed flag alone. */
function hasMailboxProof(p: { codeFlag: boolean; google: boolean; legacy: boolean }) {
  return p.codeFlag || p.google || p.legacy;
}

type Client = SupabaseClient<Database>;

async function loadStats(supabase: Client, userId: string, recordActivity = false) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { countRecordedPublishes } = await import("./publish-log.server");
  const [projects, account, recorded, owner] = await Promise.all([
    supabase.from("projects").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase
      .from("profiles")
      .select("activity_streak, last_active_on, created_at, username, bio, avatar_url, is_public")
      .eq("id", userId)
      .maybeSingle(),
    countRecordedPublishes(userId),
    supabase.rpc("is_owner", { _user_id: userId }),
  ]);
  if (projects.error || account.error) throw new Error("Could not load achievement progress.");
  const profile = account.data;
  const sites = projects.count ?? 0;
  const publishes = recorded ?? 0;
  const isOwner = owner.data === true;
  let streak = profile?.activity_streak ?? 0;
  if (recordActivity && profile) {
    const next = dailyStreak(profile.last_active_on, streak, new Date());
    if (next.today !== profile.last_active_on) {
      const { error } = await supabaseAdmin
        .from("profiles")
        .update({ last_active_on: next.today, activity_streak: next.streak })
        .eq("id", userId);
      if (!error) streak = next.streak;
    }
  }

  // Founder rank = how many profiles were created before this one.
  let founderRank = Number.MAX_SAFE_INTEGER;
  if (profile?.created_at) {
    const { count, error } = await supabaseAdmin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .lt("created_at", profile.created_at);
    if (!error && count !== null) founderRank = count + 1;
  }

  // Verified Creator needs proof the server controls that the person owns
  // the mailbox. A confirmed flag alone is not proof (sign-up can confirm an
  // address automatically), so one of these must hold: our emailed code was
  // entered, the account signs in with Google, or it predates the code step.
  let emailConfirmed = false;
  try {
    const { data: authData } = await supabaseAdmin.auth.admin.getUserById(userId);
    const user = authData?.user;
    if (user?.id === userId && user.email_confirmed_at) {
      const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
      const providers = Array.isArray(appMeta["providers"]) ? appMeta["providers"] : [];
      const legacy =
        !!user.created_at && new Date(user.created_at).getTime() < EMAIL_CODE_STEP_STARTED;
      emailConfirmed = hasMailboxProof({
        codeFlag: appMeta["bw_email_verified"] === true,
        google: providers.includes("google"),
        legacy,
      });
      // Never infer verification from a consumed code. Resending also
      // consumes older codes without proving ownership of the mailbox.
    }
  } catch {
    emailConfirmed = false;
  }
  const profileFields = [profile?.username, profile?.bio, profile?.avatar_url].filter((value) =>
    value?.trim(),
  ).length;
  return {
    sites,
    publishes,
    streak,
    founderRank,
    isOwner,
    profileFields,
    verified: emailConfirmed && profileFields === 3 && !!profile?.is_public && publishes > 0,
    publishingAvailable: recorded !== null,
  };
}

async function catalog(client: Client, install: boolean): Promise<BadgeRow[]> {
  const result = await client.from("badges").select("*").order("sort_order");
  if (result.error) throw new Error("Could not load badges.");
  const rows = result.data;
  // Both external and managed installations use the existing badges schema.
  // Only the authenticated POST handler can seed the fixed, server-owned rows.
  if (install) {
    const existing = new Set(rows.map((b) => b.key));
    const missing = missions.filter((b) => !existing.has(b.key));
    if (missing.length) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin
        .from("badges")
        .upsert(missing, { onConflict: "key", ignoreDuplicates: true });
      if (error) throw new Error("Could not initialize new badges.");
      return catalog(client, false);
    }
  }
  return rows.map((b) => ({
    ...b,
    name: b.key === "warp_owner" ? "Black Whole Owner" : b.name,
    description: descriptions[b.key] ?? b.description,
  }));
}

async function badgeSnapshot(supabase: Client, userId: string, award: boolean) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [badges, earned, stats] = await Promise.all([
    catalog(supabase, award),
    supabaseAdmin.from("user_badges").select("badge_id, earned_at").eq("user_id", userId),
    loadStats(supabase, userId, award),
  ]);
  if (earned.error) throw new Error("Could not load earned badges.");
  const dates = new Map(earned.data.map((e) => [e.badge_id, e.earned_at]));
  const list: BadgeState[] = badges
    .filter((b) => canListBadge(b, stats.isOwner))
    .map((b) => {
      const { progress, target } = progressFor(b, stats);
      const got = dates.has(b.id);
      return {
        badge: b,
        earned: got,
        earnedAt: dates.get(b.id) ?? null,
        progress: got ? target : progress,
        target,
      };
    });
  const awarded: BadgeRow[] = [];
  if (award) {
    const eligible = list.filter((b) => !b.earned && b.target > 0 && b.progress >= b.target);
    if (eligible.length) {
      const { data, error } = await supabaseAdmin
        .from("user_badges")
        .upsert(
          eligible.map((b) => ({ user_id: userId, badge_id: b.badge.id })),
          { onConflict: "user_id,badge_id", ignoreDuplicates: true },
        )
        .select("badge_id, earned_at");
      if (error) throw new Error("Could not save achievements.");
      const inserted = new Map(data.map((e) => [e.badge_id, e.earned_at]));
      for (const state of eligible) {
        const date = inserted.get(state.badge.id);
        if (date) {
          state.earned = true;
          state.earnedAt = date;
          awarded.push(state.badge);
        }
      }
    }
  }
  return { badges: list, awarded, publishingAvailable: stats.publishingAvailable };
}

export const getBadgeState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => badgeSnapshot(context.supabase, context.userId, false));

export const syncBadges = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => badgeSnapshot(context.supabase, context.userId, true));

// ------------------------------------------------------------- changelog --

export const getChangelog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: entries }, { data: profile }] = await Promise.all([
      supabase
        .from("changelog_entries")
        .select("*")
        .order("published_at", { ascending: false })
        .limit(30),
      supabase.from("profiles").select("changelog_seen_at").eq("id", userId).maybeSingle(),
    ]);
    const seenAt = (profile?.changelog_seen_at as string | null) ?? null;
    const unread = (entries ?? []).filter(
      (e: any) => !seenAt || new Date(e.published_at) > new Date(seenAt),
    ).length;
    return { entries: entries ?? [], unread };
  });

export const markChangelogSeen = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await context.supabase
      .from("profiles")
      .update({ changelog_seen_at: new Date().toISOString() })
      .eq("id", context.userId);
    return { ok: true };
  });

// ------------------------------------------------------------ broadcasts --

export const getActiveBroadcast = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: rows } = await supabase
      .from("broadcast_notifications")
      .select("*")
      .eq("active", true)
      .order("sent_at", { ascending: false })
      .limit(10);
    if (!rows?.length) return { broadcast: null };
    const { data: dismissed } = await supabase
      .from("broadcast_dismissals")
      .select("broadcast_id")
      .eq("user_id", userId);
    const seen = new Set((dismissed ?? []).map((d: any) => d.broadcast_id));
    return { broadcast: rows.find((r: any) => !seen.has(r.id)) ?? null };
  });

export const dismissBroadcast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await context.supabase
      .from("broadcast_dismissals")
      .insert({ user_id: context.userId, broadcast_id: data.id });
    return { ok: true };
  });

export const sendBroadcast = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { description: string; imageUrl?: string | null }) =>
    z
      .object({
        description: z.string().min(1).max(1000),
        imageUrl: z.string().url().nullish(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: row, error } = await context.supabase
      .from("broadcast_notifications")
      .insert({
        description: data.description,
        image_url: data.imageUrl ?? null,
        sent_by: context.userId,
        active: true,
      })
      .select()
      .single();
    if (error) throw new Error(`Could not send the broadcast: ${error.message}`);
    return { broadcast: row };
  });

export const listBroadcasts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data } = await context.supabase
      .from("broadcast_notifications")
      .select("*")
      .order("sent_at", { ascending: false })
      .limit(20);
    return { broadcasts: data ?? [] };
  });
