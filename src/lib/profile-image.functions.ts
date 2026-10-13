// Profile picture / banner uploads: real files into the public avatars bucket.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB
const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/**
 * Stores one profile image in the user's own folder of the avatars bucket
 * and returns its public URL. The caller saves that URL on the profile row
 * through updateMyPublicProfile, so a failed upload never corrupts a
 * profile.
 */
export const uploadProfileImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: { base64: string; contentType: string; kind: "avatar" | "banner" }) =>
      z
        .object({
          base64: z.string().min(16),
          contentType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
          kind: z.enum(["avatar", "banner"]),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const bytes = Buffer.from(data.base64, "base64");
    if (!bytes.length || bytes.length > MAX_BYTES) {
      throw new Error("Image must be between 1 byte and 2 MB.");
    }

    const path = `${userId}/${data.kind}-${Date.now()}.${EXT[data.contentType]}`;
    const { error } = await supabase.storage
      .from("avatars")
      .upload(path, bytes, { contentType: data.contentType, upsert: false });
    if (error) throw new Error(error.message);

    const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(path);
    if (!urlData?.publicUrl) throw new Error("Couldn't build the image URL.");
    return { url: urlData.publicUrl };
  });
