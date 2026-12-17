// Badges, admin broadcasts and the changelog bell.
// Everything here reads REAL user data — badges are only awarded when the
// requirement is genuinely met by rows that already exist in the database.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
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

/** Real counters derived from the user's own rows. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadStats(supabase: any, userId: string) {

  const [{ count: sites }, { count: flaggedPublishes }, { data: profile }] = await Promise.all([
    supabase.from("projects").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("published", true),
    supabase
      .from("profiles")
      .select("activity_streak, created_at, changelog_seen_at, username, bio, avatar_url, is_public")
      .eq("id", userId)
      .maybeSingle(),
  ]);

  // Publishing badges count real publishes from the server-only record; the
  // `published` flag alone can be set by the project's owner directly.
  const { countRecordedPublishes } = await import("./publish-log.server");
  const publishes = (await countRecordedPublishes(userId)) ?? flaggedPublishes;

  // Founder rank = how many profiles were created before this one.
  let founderRank = Number.MAX_SAFE_INTEGER;
  if (profile?.created_at) {
    const { count } = await supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .lt("created_at", profile.created_at);
    founderRank = (count ?? 0) + 1;
  }

  const { data: isOwner } = await supabase.rpc("is_owner", { _user_id: userId });
  // Verified Creator needs proof the server controls that the person owns
  // the mailbox. A confirmed flag alone is not proof (sign-up can confirm an
  // address automatically), so one of these must hold: our emailed code was
  // entered, the account signs in with Google, or it predates the code step.
  let emailConfirmed = false;
  try {
    const { data: authData } = await supabase.auth.getUser();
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
      if (!emailConfirmed && user.email) {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { count } = await supabaseAdmin
          .from("email_verifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .eq("email", user.email.toLowerCase())
          .not("consumed_at", "is", null);
        emailConfirmed = (count ?? 0) > 0;
      }
    }
  } catch {
    emailConfirmed = false;
  }
  const profileComplete =
    !!profile?.username && !!profile?.bio && !!profile?.avatar_url && profile?.is_public === true;

  return {
    sites: sites ?? 0,
    publishes: publishes ?? 0,
    streak: profile?.activity_streak ?? 0,
    founderRank,
    isOwner: !!isOwner,
    verified: emailConfirmed && profileComplete && (publishes ?? 0) > 0,
    changelogSeenAt: (profile?.changelog_seen_at as string | null) ?? null,
  };
}

function progressFor(b: BadgeRow, s: Awaited<ReturnType<typeof loadStats>>) {
  switch (b.requirement_type) {
    case "sites_generated":
      return { progress: s.sites, target: b.requirement_value };
    case "clean_publishes":
      return { progress: s.publishes, target: b.requirement_value };
    case "activity_streak":
      return { progress: s.streak, target: b.requirement_value };
    case "founder":
      // Earned by being an early builder OR by 500 real sites.
      return {
        progress: s.founderRank <= b.requirement_value ? 1 : Math.min(s.sites, 500),
        target: s.founderRank <= b.requirement_value ? 1 : 500,
      };
    case "owner":
      return { progress: s.isOwner ? 1 : 0, target: 1 };
    case "verified":
      return { progress: s.verified ? 1 : 0, target: 1 };
    default:
      return { progress: 0, target: b.requirement_value };
  }
}

/** Badge grid data: every badge with the caller's real progress. */
export const getBadgeState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: badges }, { data: earned }, stats] = await Promise.all([
      supabase.from("badges").select("*").order("sort_order"),
      supabase.from("user_badges").select("badge_id, earned_at").eq("user_id", userId),
      loadStats(supabase, userId),
    ]);
    const earnedMap = new Map((earned ?? []).map((e: any) => [e.badge_id, e.earned_at]));
    const list: BadgeState[] = ((badges ?? []) as BadgeRow[]).filter((b) => canListBadge(b, stats.isOwner)).map((b) => {
      const { progress, target } = progressFor(b, stats);
      return {
        badge: b,
        earned: earnedMap.has(b.id),
        earnedAt: (earnedMap.get(b.id) as string | undefined) ?? null,
        progress: Math.min(progress, target),
        target,
      };
    });
    return { badges: list, stats };
  });

/**
 * Checks every requirement against real data and awards anything genuinely met.
 * Returns only the badges awarded by THIS call so the UI can play the unlock
 * animation exactly once.
 */
export const syncBadges = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: badges }, { data: earned }, stats] = await Promise.all([
      supabase.from("badges").select("*").order("sort_order"),
      supabase.from("user_badges").select("badge_id").eq("user_id", userId),
      loadStats(supabase, userId),
    ]);
    const has = new Set((earned ?? []).map((e: any) => e.badge_id));
    const toAward = ((badges ?? []) as BadgeRow[]).filter((b) => {
      if (has.has(b.id)) return false;
      const { progress, target } = progressFor(b, stats);
      return progress >= target && target > 0;
    });
    if (!toAward.length) return { awarded: [] as BadgeRow[] };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("user_badges")
      .upsert(
        toAward.map((b) => ({ user_id: userId, badge_id: b.id })),
        { onConflict: "user_id,badge_id", ignoreDuplicates: true },
      );
    if (error) throw new Error(`Could not award badges: ${error.message}`);
    return { awarded: toAward };
  });

/** Records real daily activity so streak badges come from real usage. */
export const touchActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const today = new Date().toISOString().slice(0, 10);
    const { data: profile } = await supabase
      .from("profiles")
      .select("last_active_on, activity_streak")
      .eq("id", userId)
      .maybeSingle();
    if (!profile) return { streak: 0 };
    const last = profile.last_active_on as string | null;
    if (last === today) return { streak: profile.activity_streak ?? 0 };
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const streak = last === yesterday ? (profile.activity_streak ?? 0) + 1 : 1;
    // Written with the service role: the database refuses streak changes
    // that come from a signed-in browser session.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("profiles")
      .update({ last_active_on: today, activity_streak: streak })
      .eq("id", userId);
    return { streak };
  });

// ------------------------------------------------------------- changelog --

export const getChangelog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: entries }, { data: profile }] = await Promise.all([
      supabase.from("changelog_entries").select("*").order("published_at", { ascending: false }).limit(30),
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
