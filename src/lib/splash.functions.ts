// One-time site splash: banner + headline + description shown once per visitor
// (no sign-in required). Admins publish it from the admin console; the overlay
// marks it seen in the visitor's browser so it never repeats for that splash.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type SiteSplash = {
  id: string;
  imageUrl: string;
  title: string;
  description: string | null;
  durationSeconds: number;
};

const MAX_BYTES = 4 * 1024 * 1024; // 4 MB banner
const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/** The currently active splash for any visitor — no sign-in required. */
export const getSplash = createServerFn({ method: "GET" })
  .handler(async () => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data } = await supabaseAdmin
        .from("site_splash")
        .select("id, image_url, title, description, duration_seconds, active")
        .eq("active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!data) return { splash: null as SiteSplash | null };
      return {
        splash: {
          id: data.id,
          imageUrl: data.image_url,
          title: data.title,
          description: data.description,
          durationSeconds: data.duration_seconds,
        } satisfies SiteSplash,
      };
    } catch {
      // Table missing or transient error: never break the public site.
      return { splash: null as SiteSplash | null };
    }
  });

/** Uploads the splash banner into the public avatars bucket (admin only). */
export const uploadSplashImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: { base64: string; contentType: string }) =>
      z
        .object({
          base64: z.string().min(16),
          contentType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const bytes = Buffer.from(data.base64, "base64");
    if (!bytes.length || bytes.length > MAX_BYTES) {
      throw new Error("Image must be between 1 byte and 4 MB.");
    }
    const path = `splash/splash-${Date.now()}.${EXT[data.contentType]}`;
    const { error } = await context.supabase.storage
      .from("avatars")
      .upload(path, bytes, { contentType: data.contentType, upsert: false });
    if (error) throw new Error(error.message);
    const { data: urlData } = context.supabase.storage.from("avatars").getPublicUrl(path);
    if (!urlData?.publicUrl) throw new Error("Couldn't build the image URL.");
    return { url: urlData.publicUrl };
  });

/**
 * Publishes a new splash (deactivating any previous one) or deactivates the
 * current one. Publishing a new splash gives it a fresh id, so every visitor
 * sees it exactly once — even repeat visitors of an older splash.
 */
export const saveSplash = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      active: boolean;
      imageUrl?: string;
      title?: string;
      description?: string | null;
      durationSeconds?: number;
    }) =>
      z
        .object({
          active: z.boolean(),
          imageUrl: z.string().url().optional(),
          title: z.string().trim().min(1).max(120).optional(),
          description: z.string().trim().max(600).nullish(),
          durationSeconds: z.coerce.number().int().min(3).max(60).optional(),
        })
        .refine((v) => !v.active || (v.imageUrl && v.title), {
          message: "An active splash needs a banner image and a headline.",
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (!data.active) {
      const { error } = await supabaseAdmin
        .from("site_splash")
        .update({ active: false, updated_at: new Date().toISOString() })
        .eq("active", true);
      if (error) throw new Error(`Could not deactivate: ${error.message}`);
      return { active: false };
    }

    const { error: offErr } = await supabaseAdmin
      .from("site_splash")
      .update({ active: false, updated_at: new Date().toISOString() })
      .eq("active", true);
    if (offErr) throw new Error(offErr.message);

    const { data: row, error } = await supabaseAdmin
      .from("site_splash")
      .insert({
        image_url: data.imageUrl!,
        title: data.title!.trim(),
        description: data.description ?? null,
        duration_seconds: data.durationSeconds ?? 8,
        active: true,
        updated_by: context.userId,
      })
      .select("id")
      .single();
    if (error) throw new Error(`Could not publish the splash: ${error.message}`);
    return { active: true, id: row.id };
  });

/** The current splash row for the admin editor (active or the last one). */
export const getAdminSplash = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertAdmin } = await import("./admin.server");
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("site_splash")
      .select("id, image_url, title, description, duration_seconds, active, updated_at")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!data) return { splash: null as null | { id: string; imageUrl: string; title: string; description: string | null; durationSeconds: number; active: boolean } };
    return {
      splash: {
        id: data.id,
        imageUrl: data.image_url,
        title: data.title,
        description: data.description,
        durationSeconds: data.duration_seconds,
        active: data.active,
      },
    };
  });
