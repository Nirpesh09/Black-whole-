// ---------------------------------------------------------------------------
// POST /api/project-assets — slice 3 durable user assets.
//
// A chat image is uploaded to the Supabase Storage bucket "project-assets"
// under <projectId>/<uuid>-<safe-name> and its stable public URL is
// returned. The normal agent must then use that URL verbatim in the site
// (see the USER ASSETS rule in build-chat's system prompt), so a photo
// survives later edits instead of living only inside one prompt.
//
// Auth: the caller's session must own the project (checked before any
// upload). The upload itself uses the service role after that check, so
// it works even before bucket RLS policies land — the bucket + policies
// migration (slice3 migration note, NOT in the code push) still must run
// before this route is live, because without the bucket the upload fails
// and the client falls back to the old data-URL path.
//
// Limits: images only, 10 MB max. Any failure returns a plain JSON
// error — the client treats every failure as "fall back", never as a
// blocked send.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { checkRateLimit, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod } from "@/lib/api";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BUCKET = "project-assets";
const MAX_BYTES = 10 * 1024 * 1024;

// SVG is an XML document: an uploaded .svg can carry script. It is never
// served with a script-friendly content type by Supabase Storage, but it is
// still a vector we do not need — the agent only uses raster images.
const BLOCKED_TYPES = new Set(["image/svg+xml", "image/svg", "text/html", "application/xhtml+xml"]);

/** Real type check: the first bytes must match a raster image format. */
async function looksLikeImage(file: File): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const b = (i: number) => head[i] ?? 0;
  const png = b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47;
  const jpg = b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff;
  const gif = b(0) === 0x47 && b(1) === 0x49 && b(2) === 0x46;
  const webp = b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45;
  const avif = b(4) === 0x66 && b(5) === 0x74 && b(6) === 0x79 && b(7) === 0x70;
  return png || jpg || gif || webp || avif;
}

function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "upload";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").slice(0, 100);
  return cleaned || "upload";
}

export const Route = createFileRoute("/api/project-assets")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 20, windowMs: 60_000, scope: "project-assets" });
        if (!verdict.ok)
          return Response.json({ error: "rate_limited" }, { status: 429 });

        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

        let form: FormData;
        try {
          form = await request.formData();
        } catch {
          return Response.json({ error: "invalid_form" }, { status: 400 });
        }
        const projectId = String(form.get("projectId") ?? "");
        const file = form.get("file");
        if (!projectId || !(file instanceof File)) {
          return Response.json({ error: "missing_file" }, { status: 400 });
        }
        if (!file.type.startsWith("image/") || BLOCKED_TYPES.has(file.type.toLowerCase())) {
          return Response.json({ error: "images_only" }, { status: 400 });
        }
        if (file.size <= 0 || file.size > MAX_BYTES) {
          return Response.json({ error: "file_too_large" }, { status: 400 });
        }
        // The browser-declared type is a hint, never proof: read the magic
        // bytes so a renamed .svg or .html cannot slip through as "image/png".
        if (!(await looksLikeImage(file))) {
          return Response.json({ error: "images_only" }, { status: 400 });
        }

        const { data: project } = await supabase
          .from("projects")
          .select("id")
          .eq("id", projectId)
          .eq("user_id", user.id)
          .maybeSingle();
        if (!project) return Response.json({ error: "project_not_found" }, { status: 404 });

        const path = `${projectId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
        const bytes = new Uint8Array(await file.arrayBuffer());
        const { error: uploadError } = await supabaseAdmin.storage
          .from(BUCKET)
          .upload(path, bytes, { contentType: file.type, upsert: false });
        if (uploadError) {
          // Audit 5.6: log the raw error server-side, never return it.
          console.error("[project-assets] upload failed", uploadError.message);
          return Response.json({ error: "upload_failed" }, { status: 500 });
        }
        const { data } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(path);
        if (!data?.publicUrl) {
          return Response.json({ error: "upload_failed" }, { status: 500 });
        }
        return Response.json({ url: data.publicUrl, path });
      },
    },
  },
});
