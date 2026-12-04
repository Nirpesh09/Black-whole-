// Shared server-side upload validation.
//
// Every path that stores user- or provider-supplied bytes in Supabase
// Storage goes through here, so the allowlist lives in exactly one place:
//
//   * the real type comes from MAGIC BYTES, never from the declared MIME
//     or the filename extension — a renamed .exe / .svg / .html declaring
//     "image/png" is rejected;
//   * only an explicit allowlist is stored (raster images everywhere;
//     video / audio / documents only on the war-room attachment path);
//   * SVG, HTML and scripts are never storable: they are markup, not one
//     of the sniffed binary formats, and are rejected with a specific
//     reason so a caller can tell the user why;
//   * size is checked on the decoded bytes, before any upload;
//   * storage names are server-derived: the client filename is sanitised
//     (no path separators, control characters or leading dots) and the
//     stored extension always comes from the sniffed type.
//
// Pure TypeScript: no framework imports, so this module can be unit-tested
// standalone. It reuses ./image-sniff.server for raster images (the single
// source of truth for image magic bytes, including the tight AVIF ftyp
// brand check that keeps MP4/MOV from passing as images).
import { sniffImage, type SniffedImage } from "./image-sniff.server";

export type ImageMime = SniffedImage["mime"];
export type ImageExt = SniffedImage["ext"];

/** A server-verified file type: MIME + extension, both from magic bytes. */
export type SniffedFile = { mime: string; ext: string };

export type ValidationResult =
  | { ok: true; mime: string; ext: string }
  | { ok: false; error: string; reason: "empty" | "too_large" | "invalid_base64" | "unsupported_type" | "type_mismatch" | "markup" };

export type ImageValidationResult = ValidationResult & { bytes?: Uint8Array };

/** Raster images any image-only upload path accepts. */
export const IMAGE_MIMES: readonly ImageMime[] = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
];

/** The image formats profile pictures / banners / splash accept today. */
export const PROFILE_IMAGE_MIMES: readonly ImageMime[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

/**
 * True when the bytes start with markup: an HTML document, an SVG, or an
 * XML document (which is how a script-carrying SVG or a stored-XSS HTML
 * file begins). Only used to give a precise rejection reason — the
 * allowlist below rejects these bytes anyway, since no sniffed binary
 * format starts with "<".
 */
export function looksLikeMarkup(bytes: Uint8Array): boolean {
  const head = bytes.slice(0, 1024);
  const text = new TextDecoder("utf-8", { fatal: false }).decode(head);
  // Skip a UTF-8 BOM and leading whitespace: "<svg" with a BOM in front
  // is still an SVG.
  const trimmed = text.replace(/^[\uFEFF\s]*/, "");
  return /^<\s*(?:!doctype\s+html|html|svg|script|xml\b)/i.test(trimmed);
}

/**
 * Make a client-supplied filename safe to embed in a storage path.
 * Strips directory components ("../", "C:\", absolute paths), control
 * characters and null bytes, leading dots (no hidden/dot files such as
 * ".htaccess"), and anything outside [A-Za-z0-9._-]. The result never
 * contains "/" or "\" and never starts with ".". Returns "upload" when
 * nothing usable remains.
 */
export function sanitizeStorageName(name: string, maxLength = 100): string {
  const base = (name ?? "").split(/[\\/]/).pop() ?? "";
  const cleaned = base
    // Control characters and DEL, including null bytes.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]+/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    // A dash next to a dot ("photo-1-.png") is noise, not structure.
    .replace(/-\./g, ".")
    .replace(/\.-/g, ".")
    .replace(/^[.-]+/, "")
    .replace(/[.-]+$/, "")
    .slice(0, maxLength)
    .replace(/[.-]+$/, "");
  return cleaned || "upload";
}

/**
 * Like sanitizeStorageName, but drops the client extension as well: the
 * stored extension always comes from the sniffed type, so a file called
 * "photo.png" that is really a JPEG is stored as "<base>.jpg", never
 * "photo.png.jpg" and never with a lying extension.
 */
export function sanitizeStorageBaseName(name: string, maxLength = 80): string {
  const base = (name ?? "").split(/[\\/]/).pop() ?? "";
  const withoutExt = base.replace(/\.[^.]*$/, "");
  return sanitizeStorageName(withoutExt, maxLength);
}

/**
 * Make one path segment (a user id, owner id, project id) safe: only
 * [A-Za-z0-9_-] survives, so a segment can never contain "/" or "..".
 * Returns "anon" when nothing usable remains.
 */
export function sanitizeStorageSegment(segment: string | null | undefined): string {
  const cleaned = (segment ?? "").replace(/[^a-zA-Z0-9_-]+/g, "");
  return cleaned || "anon";
}

/**
 * Strict base64 decode. Buffer.from(base64, "base64") is lenient — it
 * silently drops characters outside the alphabet, so a garbage payload
 * decodes to shorter, different bytes than the caller checked. Reject
 * anything that is not canonical base64 before decoding.
 */
export function decodeBase64Strict(
  base64: string,
  maxChars: number,
): { ok: true; bytes: Uint8Array } | { ok: false; error: string } {
  if (typeof base64 !== "string" || base64.length < 4 || base64.length > maxChars) {
    return { ok: false, error: "That file could not be read." };
  }
  if (base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    return { ok: false, error: "That file could not be read." };
  }
  return { ok: true, bytes: new Uint8Array(Buffer.from(base64, "base64")) };
}

function fail(
  reason: Extract<ValidationResult, { ok: false }>["reason"],
  error: string,
): Extract<ValidationResult, { ok: false }> {
  return { ok: false, error, reason };
}

/**
 * Validate bytes as a raster image. The declared MIME (when given) must
 * match the sniffed type exactly; allowedMimes narrows the allowlist
 * further (profile pictures, for example, do not accept AVIF today).
 */
export function validateImageBytes(
  bytes: Uint8Array,
  opts: {
    declaredMime?: string | null;
    allowedMimes?: readonly string[];
    maxBytes: number;
  },
): ValidationResult {
  if (!bytes || bytes.length === 0) {
    return fail("empty", "The file is empty.");
  }
  if (bytes.length > opts.maxBytes) {
    return fail("too_large", `Files must be ${opts.maxBytes / (1024 * 1024)} MB or smaller.`);
  }
  const sniffed = sniffImage(bytes);
  if (!sniffed) {
    if (looksLikeMarkup(bytes)) {
      return fail(
        "markup",
        "That file looks like a web page, SVG or script. Only real image files are allowed.",
      );
    }
    return fail("unsupported_type", "That file is not a supported image.");
  }
  if (opts.allowedMimes && !opts.allowedMimes.includes(sniffed.mime)) {
    return fail("unsupported_type", "That file is not a supported image.");
  }
  const declared = (opts.declaredMime ?? "").trim().toLowerCase();
  if (declared && declared !== sniffed.mime) {
    return fail(
      "type_mismatch",
      "That file is not the type it claims to be. Only real image files are allowed.",
    );
  }
  return { ok: true, mime: sniffed.mime, ext: sniffed.ext };
}

/**
 * Validate a base64 image payload end to end: strict-decode the string
 * (capped before decoding, so an unbounded payload cannot be decoded
 * first and size-checked second), then validate the decoded bytes as an
 * image. Returns the decoded bytes on success so callers never decode
 * twice.
 */
export function validateBase64Image(
  base64: string,
  opts: {
    declaredMime?: string | null;
    allowedMimes?: readonly string[];
    maxBytes: number;
    maxBase64Chars: number;
  },
): ImageValidationResult {
  const decoded = decodeBase64Strict(base64, opts.maxBase64Chars);
  if (!decoded.ok) return { ok: false, error: decoded.error, reason: "invalid_base64" };
  const checked = validateImageBytes(decoded.bytes, opts);
  if (!checked.ok) return checked;
  return { ...checked, bytes: decoded.bytes };
}

/**
 * Magic-byte sniff for war-room attachments. Returns the server-verified
 * MIME + extension, or null when the bytes are not one of the allowed
 * kinds. The declared type and the filename extension are never trusted.
 *
 * EBML (WebM/Matroska) cannot tell audio-only from video by magic bytes
 * alone: a voice note is an audio/webm container. The caller passes
 * kind=voice only for the recorder path; the bytes are still verified as
 * a real EBML container first, so the worst a lying client achieves is
 * rendering a video in an <audio> player — never a script.
 */
export function sniffAttachment(bytes: Uint8Array, kind: string): SniffedFile | null {
  const b = (i: number) => bytes[i] ?? 0;
  const ascii = (from: number, len: number) =>
    String.fromCharCode(...Array.from({ length: len }, (_, k) => b(from + k)));

  // Raster images (same checks as validateImageBytes, AVIF brand-tight).
  const image = sniffImage(bytes);
  if (image) return { mime: image.mime, ext: image.ext };

  // Any other ftyp brand is a video container (mp4/mov/m4a).
  if (b(4) === 0x66 && b(5) === 0x74 && b(6) === 0x79 && b(7) === 0x70) {
    const brand = ascii(8, 4);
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
    // word/document.xml); both are non-executable either way. The
    // archive's contents are not inspected: a zip is stored and served
    // as application/zip, never executed server-side.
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

/**
 * Validate war-room attachment bytes: size cap, then the attachment
 * allowlist (raster images, video, voice-note audio, PDF / Word / ZIP /
 * plain text). SVG, HTML and anything executable are rejected.
 */
export function validateAttachmentBytes(
  bytes: Uint8Array,
  opts: { kind: string; maxBytes: number },
): ValidationResult {
  if (!bytes || bytes.length === 0) {
    return fail("empty", "The file is empty.");
  }
  if (bytes.length > opts.maxBytes) {
    return fail("too_large", `Files must be ${opts.maxBytes / (1024 * 1024)} MB or smaller.`);
  }
  if (looksLikeMarkup(bytes)) {
    return fail(
      "markup",
      "That file looks like a web page, SVG or script. That type is not allowed here.",
    );
  }
  const sniffed = sniffAttachment(bytes, opts.kind);
  if (!sniffed) {
    return fail("unsupported_type", "That file type is not allowed here.");
  }
  return { ok: true, mime: sniffed.mime, ext: sniffed.ext };
}
