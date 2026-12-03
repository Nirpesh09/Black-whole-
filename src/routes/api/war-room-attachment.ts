// ---------------------------------------------------------------------------
// POST /api/war-room-attachment — server-checked room attachments.
//
// Replaces the old client-side direct upload to the public war-room bucket
// (war-room.tsx uploadAttachment), which trusted the client-declared
// contentType, kept the original filename extension, and enforced its
// 25 MB cap only in the browser — so an SVG/HTML file could be uploaded
// and served back with a script-friendly content type.
//
// This endpoint enforces, server-side, the same discipline as
// /api/project-assets: the real type comes from magic bytes, never from
// the client claim or the filename, and the stored content type and
// extension are derived from the sniffed type. Allowed kinds are exactly
// what the room UI offers: raster images, video, voice-note audio, and
// the document types in the file picker (pdf/doc/docx/txt/zip).
// Anything else — including SVG and HTML — is rejected.
//
// Auth: same as the other war-room routes (roomCaller): a signed-in room
// member or an agent key. The upload itself uses the service role after
// that check.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod, err, internalError, ok } from "@/lib/api";
import { roomCaller } from "@/lib/agent-room-caller.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  sanitizeStorageBaseName,
  validateAttachmentBytes,
} from "@/lib/upload-validation.server";

const BUCKET = "war-room";
const MAX_BYTES = 25 * 1024 * 1024; // matches the room UI's client-side cap

export const Route = createFileRoute("/api/war-room-attachment")({
  server: {
    handlers: {
      async POST({ request }: { request: Request }) {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 20, windowMs: 60_000, scope: "war-room" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const who = await roomCaller(request);
        if (!who) return err("unauthorized", "Sign in to the room first.", 401);

        let form: FormData;
        try {
          form = await request.formData();
        } catch {
          return err("invalid_form", "The upload could not be read.", 400);
        }
        const file = form.get("file");
        if (!(file instanceof File)) {
          return err("missing_file", "No file was uploaded.", 400);
        }
        if (file.size <= 0 || file.size > MAX_BYTES) {
          return err("file_too_large", "Files must be between 1 byte and 25 MB.", 400);
        }
        // "kind" only picks the presentational label inside one verified
        // container family (voice vs video WebM). It never admits a type
        // the magic bytes do not support.
        const kind = String(form.get("kind") ?? "file");
        const name = String(form.get("name") ?? file.name ?? "file").slice(0, 160);

        let bytes: Uint8Array;
        try {
          bytes = new Uint8Array(await file.arrayBuffer());
        } catch {
          return err("invalid_form", "The upload could not be read.", 400);
        }
        // Shared upload validation: the real type comes from magic bytes,
        // never the client claim or the filename, and the stored content
        // type and extension are derived from the sniffed type. SVG, HTML
        // and anything executable are rejected.
        const checked = validateAttachmentBytes(bytes, { kind, maxBytes: MAX_BYTES });
        if (!checked.ok) {
          if (checked.reason === "too_large") {
            return err("file_too_large", "Files must be between 1 byte and 25 MB.", 400);
          }
          return err("unsupported_file", "That file type is not allowed in the war room.", 400);
        }
        const sniffed = { mime: checked.mime, ext: checked.ext };

        const path = `war-room/${Date.now()}-${Math.random().toString(36).slice(2)}-${sanitizeStorageBaseName(name)}.${sniffed.ext}`;
        const { error: uploadError } = await supabaseAdmin.storage
          .from(BUCKET)
          .upload(path, bytes, { contentType: sniffed.mime, upsert: false });
        if (uploadError) {
          console.error("[war-room-attachment] upload failed:", uploadError.message);
          return internalError("upload_failed");
        }
        const { data } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(path);
        if (!data?.publicUrl) {
          return internalError("upload_failed");
        }
        return ok({ url: data.publicUrl, type: sniffed.mime, name: name || "file" });
      },
    },
  },
});
