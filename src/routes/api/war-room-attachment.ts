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

const BUCKET = "war-room";
const MAX_BYTES = 25 * 1024 * 1024; // matches the room UI's client-side cap

type SniffedFile = { mime: string; ext: string };

function safeBaseName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").slice(0, 80);
  return cleaned.replace(/\.[^.]*$/, "") || "file";
}

/**
 * Magic-byte sniff. Returns the server-verified MIME + extension, or null
 * when the bytes are not one of the allowed kinds. The declared type and
 * the filename extension are never trusted.
 *
 * EBML (WebM/Matroska) cannot tell audio-only from video by magic bytes
 * alone: a voice note is an audio/webm container. The caller passes
 * kind=voice only for the recorder path; the bytes are still verified as
 * a real EBML container first, so the worst a lying client achieves is
 * rendering a video in an <audio> player — never a script.
 */
function sniffAttachment(bytes: Uint8Array, kind: string): SniffedFile | null {
  const b = (i: number) => bytes[i] ?? 0;
  const ascii = (from: number, len: number) =>
    String.fromCharCode(...Array.from({ length: len }, (_, k) => b(from + k)));

  // Raster images (same checks as project-assets).
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47)
    return { mime: "image/png", ext: "png" };
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff)
    return { mime: "image/jpeg", ext: "jpg" };
  if (b(0) === 0x47 && b(1) === 0x49 && b(2) === 0x46)
    return { mime: "image/gif", ext: "gif" };
  if (b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45)
    return { mime: "image/webp", ext: "webp" };
  if (b(4) === 0x66 && b(5) === 0x74 && b(6) === 0x79 && b(7) === 0x70) {
    const brand = ascii(8, 4);
    if (brand === "avif" || brand === "avis" || brand === "mif1" || brand === "msf1")
      return { mime: "image/avif", ext: "avif" };
    // Any other ftyp brand is a video container (mp4/mov/m4a).
    if (brand.startsWith("qt")) return { mime: "video/quicktime", ext: "mov" };
    if (brand === "M4A ") return { mime: "audio/mp4", ext: "m4a" };
    return { mime: "video/mp4", ext: "mp4" };
  }

  // EBML: WebM (audio or video) / Matroska.
  if (b(0) === 0x1a && b(1) === 0x45 && b(2) === 0xdf && b(3) === 0xa3)
    return kind === "voice"
      ? { mime: "audio/webm", ext: "webm" }
      : { mime: "video/webm", ext: "webm" };

  // Audio: Ogg, MP3 (ID3 or frame sync), WAV.
  if (ascii(0, 4) === "OggS") return { mime: "audio/ogg", ext: "ogg" };
  if (ascii(0, 3) === "ID3" || (b(0) === 0xff && (b(1) & 0xe0) === 0xe0))
    return { mime: "audio/mpeg", ext: "mp3" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WAVE")
    return { mime: "audio/wav", ext: "wav" };

  // Documents: PDF, legacy Word (OLE), ZIP-based (zip/docx).
  if (ascii(0, 4) === "%PDF") return { mime: "application/pdf", ext: "pdf" };
  if (b(0) === 0xd0 && b(1) === 0xcf && b(2) === 0x11 && b(3) === 0xe0)
    return { mime: "application/msword", ext: "doc" };
  if (b(0) === 0x50 && b(1) === 0x4b && b(2) === 0x03 && b(3) === 0x04) {
    // A zip container. Tell a Word document apart from a plain zip by
    // the filenames stored in the archive (docx always carries
    // word/document.xml); both are non-executable either way.
    const probe = new TextDecoder("utf-8", { fatal: false }).decode(bytes.slice(0, 65536));
    if (probe.includes("word/document.xml")) {
      return { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ext: "docx" };
    }
    return { mime: "application/zip", ext: "zip" };
  }

  // Plain text: printable bytes only, and never markup — an .html file
  // renamed to .txt must not come back served as text that a browser
  // could sniff into script.
  if (bytes.length > 0) {
    const head = bytes.slice(0, 512);
    const text = new TextDecoder("utf-8", { fatal: false }).decode(head);
    const printable = [...text].every((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127);
    });
    if (printable && !/<\s*(html|script|svg|iframe|object|embed|form|style|link|meta)\b/i.test(text)) {
      return { mime: "text/plain", ext: "txt" };
    }
  }

  return null;
}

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
        const sniffed = sniffAttachment(bytes, kind);
        if (!sniffed) {
          return err("unsupported_file", "That file type is not allowed in the war room.", 400);
        }

        const path = `war-room/${Date.now()}-${Math.random().toString(36).slice(2)}-${safeBaseName(name)}.${sniffed.ext}`;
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
