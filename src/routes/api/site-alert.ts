// POST /api/site-alert  (header: x-watch-secret: <WATCH_SECRET>)
//
// Called by the 24/7 GitHub Actions watcher. The watcher crawls every page; when
// it finds problems it posts them here and this route emails the owner via Resend.
//
// Body: { subject, html, fingerprint, kind: "crawl" | "recovered" }
//
// De-duplication: the same set of problems (same fingerprint) is emailed at most once
// every 6 hours. When everything is healthy again after an outage, ONE "recovered"
// email is sent.
import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod, readJsonBody } from "@/lib/api";
import { REALERT_AFTER_MS, sendOwnerAlert } from "@/lib/site-alert.server";

function secretOk(provided: string | undefined): boolean {
  const expected = process.env.WATCH_SECRET ?? "";
  if (!expected || !provided || provided.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
  } catch {
    return false;
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const Route = createFileRoute("/api/site-alert")({
  server: {
    handlers: {
      async POST({ request }: { request: Request }) {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 30, windowMs: 60_000, scope: "site-alert" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        if (!secretOk(request.headers.get("x-watch-secret") ?? undefined)) {
          return json({ error: "unauthorized" }, 401);
        }

        const bodyResult = await readJsonBody<Record<string, unknown>>(request);
        if (!bodyResult.ok) return bodyResult.response;
        const body = bodyResult.body ?? {};

        const kind = body.kind === "recovered" ? "recovered" : "crawl";
        const subject = typeof body.subject === "string" ? body.subject.slice(0, 200) : "black whole alert";
        const html = typeof body.html === "string" ? body.html.slice(0, 100_000) : "";
        const fingerprint = typeof body.fingerprint === "string" ? body.fingerprint.slice(0, 4000) : "";

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: state } = await supabaseAdmin
          .from("site_watch_state")
          .select("*")
          .eq("kind", "crawl")
          .maybeSingle();
        const now = new Date();

        if (kind === "recovered") {
          // Only email if we previously reported a problem.
          if (state?.unhealthy) {
            await supabaseAdmin
              .from("site_watch_state")
              .upsert({ kind: "crawl", fingerprint: "", unhealthy: false, last_emailed: state.last_emailed, updated_at: now.toISOString() });
            const sent = await sendOwnerAlert(
              "✅ black whole is healthy again",
              `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;"><h2>✅ Recovered</h2><p>Every page checked by the 24/7 watcher is responding normally again as of ${now.toISOString()} (UTC).</p></div>`,
            );
            return json({ ok: true, recovered: true, sent });
          }
          return json({ ok: true, recovered: false });
        }

        const lastEmailed = state?.last_emailed ? new Date(state.last_emailed).getTime() : 0;
        const sameProblem = state?.unhealthy && state.fingerprint === fingerprint;
        const withinWindow = now.getTime() - lastEmailed < REALERT_AFTER_MS;

        if (sameProblem && withinWindow) {
          return json({ ok: true, deduped: true });
        }

        const sent = await sendOwnerAlert(subject, html);
        await supabaseAdmin.from("site_watch_state").upsert({
          kind: "crawl",
          fingerprint,
          unhealthy: true,
          last_emailed: sent ? now.toISOString() : state?.last_emailed ?? null,
          updated_at: now.toISOString(),
        });
        return json({ ok: true, sent }, sent ? 200 : 502);
      },
    },
  },
});
