// Server-only magic-byte sniff for raster images.
//
// The browser-declared content type is a hint, never proof: a renamed
// .svg / .html declaring "image/png" must be rejected. This is the same
// check src/routes/api/project-assets.ts runs (looksLikeImage), factored
// out so the base64 upload paths (profile images, splash banner) can use
// it without importing anything from a route file. Unlike the route
// version it also returns the detected MIME, so callers can verify the
// declared type matches the real bytes and derive the file extension
// from the sniffed type instead of the client claim. One deliberate
// tightening vs the route version: AVIF is only accepted when the ftyp
// brand is avif/avis/mif1/msf1, so an MP4 (ftyp, other brand) cannot
// pass as an image.

export type SniffedImage = {
  mime: "image/png" | "image/jpeg" | "image/gif" | "image/webp" | "image/avif";
  ext: "png" | "jpg" | "gif" | "webp" | "avif";
};

/** Real type check: the first bytes must match a raster image format. */
export function sniffImage(bytes: Uint8Array): SniffedImage | null {
  const b = (i: number) => bytes[i] ?? 0;
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47)
    return { mime: "image/png", ext: "png" };
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff)
    return { mime: "image/jpeg", ext: "jpg" };
  if (b(0) === 0x47 && b(1) === 0x49 && b(2) === 0x46)
    return { mime: "image/gif", ext: "gif" };
  if (b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45)
    return { mime: "image/webp", ext: "webp" };
  // AVIF is an ftyp box whose brand is avif/avis (or a compatible
  // mif1/msf1 brand). Checking the brand matters: a bare "ftyp" at
  // offset 4 is also how MP4/MOV start, and those are not images.
  if (b(4) === 0x66 && b(5) === 0x74 && b(6) === 0x79 && b(7) === 0x70) {
    const brand = String.fromCharCode(b(8), b(9), b(10), b(11));
    if (brand === "avif" || brand === "avis" || brand === "mif1" || brand === "msf1")
      return { mime: "image/avif", ext: "avif" };
  }
  return null;
}
