// Public creator profiles: directory search, profile pages and self-editing.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import { configuredSupabasePair } from "@/lib/supabase-endpoint.server";

function publicClient() {
  const { url, key } = configuredSupabasePair();
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}


/**
 * The anonymous profile pages read the `public_profiles` view, never the base
 * table: the base table carries plan, staff and owner fields that must not be
 * visible to other people. The view is newer than the generated Database
 * types, so it is reached through this one narrow accessor instead of editing
 * generated files.
 */
function publicProfilesView(
  client: ReturnType<typeof publicClient>,
  relation: "public_profiles" | "profiles" = "public_profiles",
) {
  // Same row shape as the columns we select, so the "profiles" builder type fits.
  // Calling .from("profiles") only to borrow its type is avoided: the relation is
  // looked up by name and cast to the identical builder type.
  const untyped = client as unknown as { from: (relation: string) => unknown };
  return untyped.from(relation) as PublicProfilesBuilder;
}

type ProfileQueryOutcome = {
  data: unknown[] | null;
  error: { code?: string; message?: string } | null;
};

/**
 * Run a public-profile read against the `public_profiles` view, falling back to
 * the base table with the identical column list while the migration that creates
 * the view has not been applied to this database yet.
 *
 * The fallback is not a privacy regression: it selects only PUBLIC_COLUMNS and
 * only rows with is_public = true, which is exactly what the view exposes. The
 * view is tried first on every call, so once the migration runs this fallback is
 * never used again.
 */
export async function runPublicProfileQuery(
  client: ReturnType<typeof publicClient>,
  build: (rel: PublicProfilesBuilder) => unknown,
): Promise<PublicProfile[]> {
  const attempt = async (relation: "public_profiles" | "profiles") => {
    const built = build(publicProfilesView(client, relation)) as PublicProfilesBuilder;
    // The public_profiles view already exposes only public rows and deliberately
    // does not include is_public. Only the legacy base-table fallback needs (and
    // is allowed) to apply that filter itself.
    const query = relation === "profiles" ? built.eq("is_public", true) : built;
    const result = (await query) as ProfileQueryOutcome;
    return result;
  };

  const viaView = await attempt("public_profiles");
  if (!viaView.error) return (viaView.data ?? []) as PublicProfile[];

  const missing =
    viaView.error.code === "PGRST205" ||
    /schema cache|does not exist/i.test(viaView.error.message ?? "");
  if (!missing) return [];

  const viaTable = await attempt("profiles");
  if (viaTable.error) return [];
  return (viaTable.data ?? []) as PublicProfile[];
}

/**
 * The narrow shape of a PostgREST read on the public profile relation: only the
 * filters and ordering this file uses, and thenable so it can be awaited. The
 * relation itself is looked up by name, so the generated Database types (which
 * predate the view) cannot describe it.
 */
type PublicProfilesBuilder = {
  select: (columns: string) => PublicProfilesBuilder;
  eq: (column: string, value: unknown) => PublicProfilesBuilder;
  ilike: (column: string, value: string) => PublicProfilesBuilder;
  or: (filter: string) => PublicProfilesBuilder;
  order: (column: string, options?: { ascending?: boolean }) => PublicProfilesBuilder;
  limit: (count: number) => PublicProfilesBuilder;
  then: PromiseLike<unknown>["then"];
};

const PUBLIC_COLUMNS =
  "id, username, display_name, avatar_url, banner_url, bio, tagline, location, website_url, activity_streak, created_at";

export type PublicProfile = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  bio: string | null;
  tagline: string | null;
  location: string | null;
  website_url: string | null;
  activity_streak: number;
  created_at: string;
};

export type ProfileBadge = { key: string; name: string; tier: string; earned_at: string };

/** Directory search — public, no auth required. */
export const searchProfiles = createServerFn({ method: "GET" })
  .inputValidator((d: { q?: string }) =>
    z.object({ q: z.string().max(60).optional() }).parse(d ?? {}),
  )
  .handler(async ({ data }) => {
    const supabase = publicClient();
    const qRaw = (data.q ?? "").trim();
    // Strip PostgREST filter syntax so the text can't change the query.
    const q = qRaw.replace(/[^\p{L}\p{N}\s_-]/gu, "").slice(0, 60);

    const profiles = await runPublicProfileQuery(supabase, (rel) => {
      let query = rel
        .select(PUBLIC_COLUMNS)
                .order("activity_streak", { ascending: false })
        .limit(48);
      if (q)
        query = query.or(
          `username.ilike.%${q}%,display_name.ilike.%${q}%,tagline.ilike.%${q}%`,
        );
      return query;
    });
    if (!profiles.length) return [] as (PublicProfile & { badges: ProfileBadge[] })[];

    const { data: badgeRows } = await supabase
      .from("user_badges")
      .select("user_id, earned_at, badges(key, name, tier)")
      .in(
        "user_id",
        profiles.map((p) => p.id),
      );

    const byUser = new Map<string, ProfileBadge[]>();
    for (const r of (badgeRows ?? []) as unknown as {
      user_id: string;
      earned_at: string;
      badges: { key: string; name: string; tier: string } | null;
    }[]) {
      if (!r.badges) continue;
      const list = byUser.get(r.user_id) ?? [];
      list.push({ ...r.badges, earned_at: r.earned_at });
      byUser.set(r.user_id, list);
    }

    return profiles.map((p) => ({ ...p, badges: byUser.get(p.id) ?? [] }));
  });

/** A single public profile with badges and published sites. */
export const getPublicProfile = createServerFn({ method: "GET" })
  .inputValidator((d: { username: string }) =>
    z.object({ username: z.string().min(1).max(60) }).parse(d),
  )
  .handler(async ({ data }) => {
    const supabase = publicClient();
    const rows = await runPublicProfileQuery(supabase, (rel) =>
      rel
        .select(PUBLIC_COLUMNS)
                .ilike("username", data.username)
        .limit(1),
    );

    const profile = rows[0];
    if (!profile) return null;

    // Prompts are fetched via the service role: the anon API grants
    // intentionally exclude the prompt column (full AI build prompts are not
    // public API data), so the profile page reads them server-side instead.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: badgeRows }, { data: sites }] = await Promise.all([
      supabase
        .from("user_badges")
        .select("earned_at, badges(key, name, tier, description)")
        .eq("user_id", profile.id),
      supabaseAdmin
        .from("projects")
        .select("id, name, slug, updated_at")
        .eq("user_id", profile.id)
        .eq("published", true)
        .order("updated_at", { ascending: false })
        .limit(12),
    ]);

    const badges = ((badgeRows ?? []) as unknown as {
      earned_at: string;
      badges: { key: string; name: string; tier: string; description: string } | null;
    }[])
      .filter((r) => r.badges)
      .map((r) => ({ ...r.badges!, earned_at: r.earned_at }));

    return { profile, badges, sites: sites ?? [] };
  });

/** The caller's own editable profile. */
export const getMyPublicProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("profiles")
      .select(`${PUBLIC_COLUMNS}, is_public`)
      .eq("id", context.userId)
      .maybeSingle();
    return data;
  });

const USERNAME = /^[a-zA-Z0-9_]{3,24}$/;

export const updateMyPublicProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      username?: string;
      display_name?: string;
      tagline?: string;
      bio?: string;
      banner_url?: string;
      avatar_url?: string;
      location?: string;
      website_url?: string;
      is_public?: boolean;
    }) =>
      z
        .object({
          username: z.string().optional(),
          display_name: z.string().max(60).optional(),
          tagline: z.string().max(120).optional(),
          bio: z.string().max(600).optional(),
          banner_url: z.string().max(600).optional(),
          avatar_url: z.string().max(600).optional(),
          location: z.string().max(80).optional(),
          website_url: z.string().max(200).optional(),
          is_public: z.boolean().optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const patch: Record<string, unknown> = { ...data };

    if (typeof data.username === "string") {
      const u = data.username.trim();
      if (!USERNAME.test(u))
        throw new Error("Username must be 3-24 characters: letters, numbers or underscore.");
      const { data: taken } = await (context.supabase as unknown as {
        rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: boolean | null }>;
      }).rpc("username_taken", { _username: u, _except: context.userId });
      if (taken) throw new Error("That username is already taken.");
      patch["username"] = u;
    }

    const { error } = await context.supabase
      .from("profiles")
      .update(patch as never)
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
