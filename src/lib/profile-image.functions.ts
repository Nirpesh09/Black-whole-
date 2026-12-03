// Profile picture / banner uploads: real files into the public avatars bucket.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { PROFILE_IMAGE_MIMES, validateBase64Image } from "./upload-validation.server";

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB
// Base64 inflates by 4/3: 2 MiB of bytes is at most ~2.8M chars. Cap the
// string itself so an unbounded base64 payload cannot be decoded first
// and size-checked second.
const MAX_BASE64_CHARS = 2_800_000;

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
          base64: z.string().min(16).max(MAX_BASE64_CHARS),
          contentType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
          kind: z.enum(["avatar", "banner"]),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Shared upload validation: strict base64 decode, 2 MB cap, and the
    // magic bytes must be a real raster image of the declared type, so a
    // renamed .svg / .html / executable cannot slip through as "image/png".
    // The stored extension and content type come from the sniffed type.
    const checked = validateBase64Image(data.base64, {
      declaredMime: data.contentType,
      allowedMimes: PROFILE_IMAGE_MIMES,
      maxBytes: MAX_BYTES,
      maxBase64Chars: MAX_BASE64_CHARS,
    });
    if (!checked.ok) {
      throw new Error(checked.reason === "too_large" ? "Image must be between 1 byte and 2 MB." : checked.error);
    }
    const bytes = checked.bytes!;

    const path = `${userId}/${data.kind}-${Date.now()}.${checked.ext}`;
    const { error } = await supabase.storage
      .from("avatars")
      .upload(path, bytes, { contentType: checked.mime, upsert: false });
    if (error) {
      console.error("[profile-image] avatar upload failed:", error.message);
      throw new Error("Could not save that image. Try again.");
    }

    const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(path);
    if (!urlData?.publicUrl) throw new Error("Couldn't build the image URL.");
    return { url: urlData.publicUrl };
  });
