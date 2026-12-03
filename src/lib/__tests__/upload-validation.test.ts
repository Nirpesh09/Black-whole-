import { describe, expect, it } from "vitest";
import {
  decodeBase64Strict,
  looksLikeMarkup,
  sanitizeStorageBaseName,
  sanitizeStorageName,
  sanitizeStorageSegment,
  sniffAttachment,
  validateAttachmentBytes,
  validateBase64Image,
  validateImageBytes,
} from "../upload-validation.server";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
const AVIF = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66]);
const MP4 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
const EXE = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]);
const ELF = new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00]);
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 0x25, 0xe2, 0xe3]);
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
const ZIP = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00, 0x00]);

function textBytes(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

const HTML = textBytes("<!DOCTYPE html><html><body><script>alert(1)</script></body></html>");
const SVG_SCRIPT = textBytes(
  '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>',
);
const SVG_PLAIN = textBytes('<svg xmlns="http://www.w3.org/2000/svg"><circle cx="5" cy="5" r="4"/></svg>');

describe("validateImageBytes — allowed types pass", () => {
  it("accepts PNG, JPEG, GIF, WebP and AVIF with the sniffed mime/ext", () => {
    expect(validateImageBytes(PNG, { maxBytes: 1024 })).toEqual({ ok: true, mime: "image/png", ext: "png" });
    expect(validateImageBytes(JPEG, { maxBytes: 1024 })).toEqual({ ok: true, mime: "image/jpeg", ext: "jpg" });
    expect(validateImageBytes(GIF, { maxBytes: 1024 })).toEqual({ ok: true, mime: "image/gif", ext: "gif" });
    expect(validateImageBytes(WEBP, { maxBytes: 1024 })).toEqual({ ok: true, mime: "image/webp", ext: "webp" });
    expect(validateImageBytes(AVIF, { maxBytes: 1024 })).toEqual({ ok: true, mime: "image/avif", ext: "avif" });
  });

  it("accepts a matching declared MIME", () => {
    expect(validateImageBytes(PNG, { declaredMime: "image/png", maxBytes: 1024 }).ok).toBe(true);
  });

  it("narrows the allowlist when allowedMimes is given (profile images reject AVIF)", () => {
    const r = validateImageBytes(AVIF, {
      allowedMimes: ["image/jpeg", "image/png", "image/webp", "image/gif"],
      maxBytes: 1024,
    });
    expect(r.ok).toBe(false);
    expect(validateImageBytes(PNG, {
      allowedMimes: ["image/jpeg", "image/png", "image/webp", "image/gif"],
      maxBytes: 1024,
    }).ok).toBe(true);
  });
});

describe("validateImageBytes — rejections", () => {
  it("rejects executables (MZ, ELF) as unsupported, never as images", () => {
    for (const bytes of [EXE, ELF]) {
      const r = validateImageBytes(bytes, { declaredMime: "image/png", maxBytes: 1024 });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe("unsupported_type");
    }
  });

  it("rejects HTML and SVG with a specific markup reason", () => {
    for (const bytes of [HTML, SVG_SCRIPT, SVG_PLAIN]) {
      const r = validateImageBytes(bytes, { declaredMime: "image/png", maxBytes: 1024 });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe("markup");
    }
    expect(looksLikeMarkup(SVG_SCRIPT)).toBe(true);
    expect(looksLikeMarkup(HTML)).toBe(true);
    expect(looksLikeMarkup(PNG)).toBe(false);
  });

  it("rejects a declared-MIME / magic-byte mismatch (JPEG bytes as image/png)", () => {
    const r = validateImageBytes(JPEG, { declaredMime: "image/png", maxBytes: 1024 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("type_mismatch");
  });

  it("rejects an MP4 as an image — a bare ftyp box is not AVIF", () => {
    const r = validateImageBytes(MP4, { declaredMime: "image/avif", maxBytes: 1024 });
    expect(r.ok).toBe(false);
  });

  it("rejects empty and oversized payloads", () => {
    expect(validateImageBytes(new Uint8Array(0), { maxBytes: 1024 }).ok).toBe(false);
    const big = new Uint8Array(1025);
    big.set(PNG);
    const r = validateImageBytes(big, { maxBytes: 1024 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("too_large");
  });
});

describe("validateBase64Image / decodeBase64Strict", () => {
  it("accepts canonical base64 of a real PNG and returns the decoded bytes", () => {
    const b64 = Buffer.from(PNG).toString("base64");
    const r = validateBase64Image(b64, {
      declaredMime: "image/png",
      maxBytes: 1024,
      maxBase64Chars: 100,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.bytes).toEqual(PNG);
  });

  it("rejects base64 with characters outside the alphabet (Buffer.from would silently drop them)", () => {
    const bad = Buffer.from(PNG).toString("base64").slice(0, 8) + "!!!";
    const r = decodeBase64Strict(bad, 100);
    expect(r.ok).toBe(false);
    const vr = validateBase64Image(bad, { maxBytes: 1024, maxBase64Chars: 100 });
    expect(vr.ok).toBe(false);
    if (!vr.ok) expect(vr.reason).toBe("invalid_base64");
  });

  it("rejects a base64 string over the char cap before decoding", () => {
    const r = validateBase64Image(Buffer.from(PNG).toString("base64"), {
      maxBytes: 1024,
      maxBase64Chars: 4,
    });
    expect(r.ok).toBe(false);
  });
});

describe("filename sanitisation", () => {
  it("strips traversal, absolute paths and separators", () => {
    expect(sanitizeStorageName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeStorageName("..\\..\\windows\\system32\\evil.exe")).toBe("evil.exe");
    expect(sanitizeStorageName("/abs/path/photo.png")).toBe("photo.png");
    expect(sanitizeStorageName("a/b/c.png")).toBe("c.png");
    expect(sanitizeStorageName("../../../x")).toBe("x");
  });

  it("strips leading dots and control/null bytes, never returns a dotfile", () => {
    expect(sanitizeStorageName(".htaccess")).toBe("htaccess");
    expect(sanitizeStorageName("...hidden")).toBe("hidden");
    expect(sanitizeStorageName("a\u0000b.png")).toBe("ab.png");
    expect(sanitizeStorageName("...")).toBe("upload");
    expect(sanitizeStorageName("")).toBe("upload");
  });

  it("keeps safe names, collapses runs of separators, caps length", () => {
    expect(sanitizeStorageName("my photo (1).png")).toBe("my-photo-1.png");
    expect(sanitizeStorageName("a".repeat(200))).toHaveLength(100);
  });

  it("sanitizeStorageBaseName drops the client extension (extension comes from sniffing)", () => {
    expect(sanitizeStorageBaseName("photo.png")).toBe("photo");
    expect(sanitizeStorageBaseName("../../evil.jpg")).toBe("evil");
    // A dotfile has no stem once its "extension" is stripped — safe fallback.
    expect(sanitizeStorageBaseName(".htaccess")).toBe("upload");
  });

  it("sanitizeStorageSegment strips slashes and dots from path segments", () => {
    expect(sanitizeStorageSegment("../../../etc")).toBe("etc");
    expect(sanitizeStorageSegment("user-123_abc")).toBe("user-123_abc");
    expect(sanitizeStorageSegment("")).toBe("anon");
    expect(sanitizeStorageSegment(undefined)).toBe("anon");
  });
});

describe("sniffAttachment / validateAttachmentBytes — war-room allowlist", () => {
  it("accepts images, PDF, ZIP, WebM, and text", () => {
    expect(sniffAttachment(PNG, "file")).toEqual({ mime: "image/png", ext: "png" });
    expect(sniffAttachment(PDF, "file")).toEqual({ mime: "application/pdf", ext: "pdf" });
    expect(sniffAttachment(ZIP, "file")).toEqual({ mime: "application/zip", ext: "zip" });
    expect(sniffAttachment(WEBM, "file")).toEqual({ mime: "video/webm", ext: "webm" });
    expect(sniffAttachment(WEBM, "voice")).toEqual({ mime: "audio/webm", ext: "webm" });
    expect(sniffAttachment(textBytes("hello world\nplain notes"), "file")).toEqual({
      mime: "text/plain",
      ext: "txt",
    });
  });

  it("tells MP4/MOV apart from AVIF by ftyp brand", () => {
    expect(sniffAttachment(MP4, "file")).toEqual({ mime: "video/mp4", ext: "mp4" });
    expect(sniffAttachment(AVIF, "file")).toEqual({ mime: "image/avif", ext: "avif" });
  });

  it("tells a docx apart from a plain zip by word/document.xml", () => {
    const head = new Uint8Array(128);
    head.set(ZIP);
    head.set(textBytes("word/document.xml"), 30);
    expect(sniffAttachment(head, "file")).toEqual({
      mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ext: "docx",
    });
  });

  it("rejects SVG/HTML and executables as attachments", () => {
    for (const bytes of [SVG_SCRIPT, HTML, EXE]) {
      expect(validateAttachmentBytes(bytes, { kind: "file", maxBytes: 1024 }).ok).toBe(false);
      expect(sniffAttachment(bytes, "file")).toBeNull();
    }
  });

  it("rejects text that hides markup, and oversized attachments", () => {
    const sneaky = textBytes("hello\n<script>alert(1)</script>");
    expect(validateAttachmentBytes(sneaky, { kind: "file", maxBytes: 1024 }).ok).toBe(false);
    const big = new Uint8Array(2048);
    big.set(PNG);
    const r = validateAttachmentBytes(big, { kind: "file", maxBytes: 1024 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("too_large");
  });
});
