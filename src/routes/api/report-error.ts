// POST /api/report-error
//
// Called automatically from every visitor's browser when a JS error, unhandled
// rejection or failed request happens (see src/lib/user-error-reporter.ts).
// Public by necessity, so it is defensive: strict rate limits, size caps, noise
// filtering, and de-duplication so one bug hitting 1,000 users sends ONE email.
import { createFileRoute } from "@tanstack/react-router";
import { createHash } from "node:crypto";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod } from "@/lib/api";
import { REALERT_AFTER_MS, sendUserErrorEmail } from "@/lib/site-alert.server";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Errors that are not our bug: extensions, bots, flaky networks, browser quirks. */
const NOISE = [
  /ResizeObserver loop/i,
  /chrome-extension:|moz-extension:|safari-extension:/i,
  /Script error\.?$/i, // cross-origin script with no detail; unactionable
  /Non-Error promise rejection/i,
  /AbortError|The user aborted a request|signal is aborted/i,
  /Load failed$|Failed to fetch$|NetworkError when attempting/i, // visitor went offline / navigated away
  /cancelled|canceled/i,
  /googletag|adsbygoogle|pagead|doubleclick|googlesyndication/i, // ad scripts
  /turnstile|challenges\.cloudflare/i,
  /ChunkLoadError|Loading chunk .* failed|Importing a module script failed|dynamically imported module/i, // stale deploy tab; self-heals on reload
  /window\.ethereum|selectedAddress/i, // injected wallet hitting our page
  /__firefox__/i, // Firefox reader mode shim
  /\b__NEXT|__REACT_DEVTOOLS|hydration failed because the server rendered HTML/i,
];

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

/** Strip ids/numbers/urls so the "same" bug groups into one fingerprint. */
function normalise(msg: string): string {
  return msg
    .replace(/https?:\/\/[^\s)]+/g, "<url>")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>")
    .replace(/\b\d{3,}\b/g, "<n>")
    .slice(0, 300);
}

export const Route = createFileRoute("/api/report-error")({
  server: {
    handlers: {
      async POST({ request }: { request: Request }) {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        // Per-IP: a single browser in a render loop must not hammer us.
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 20, windowMs: 60_000, scope: "report-error" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        // Hard body cap (~16 KB) before parsing.
        const raw = await request.text();
        if (raw.length > 16_000) return json({ error: "too large" }, 413);

        let b: Record<string, unknown>;
        try {
          b = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          return json({ error: "invalid json" }, 400);
        }

        const message = clip(b.message, 500).trim();
        if (!message) return json({ ok: true, ignored: "empty" });
        if (NOISE.some((re) => re.test(message))) return json({ ok: true, ignored: "noise" });

        const kind = clip(b.kind, 30) || "error";
        const pageUrl = clip(b.pageUrl, 500);
        // Only our own pages: ignore reports about other origins (spoofing / embedded copies).
        try {
          const host = new URL(pageUrl).hostname;
          if (host !== "blackwhole.online" && host !== "www.blackwhole.online") {
            return json({ ok: true, ignored: "foreign-origin" });
          }
        } catch {
          return json({ ok: true, ignored: "bad-url" });
        }

        const path = (() => {
          try {
            return new URL(pageUrl).pathname;
          } catch {
            return "";
          }
        })();
        const fingerprint = createHash("sha256")
          .update(`${kind}|${normalise(message)}|${path}`)
          .digest("hex")
          .slice(0, 32);

        // One caller counts once per bug per half hour, so a single visitor
        // (or script) cannot inflate a report's count or re-trigger alerts.
        const once = await checkRateLimitShared(request, {
          limit: 1,
          windowMs: 30 * 60_000,
          scope: `report-error:${fingerprint}`,
        });
        if (!once.ok) return json({ ok: true, ignored: "duplicate" });

        const stack = clip(b.stack, 2000);
        const userAgent = clip(b.userAgent, 220);
        const viewport = clip(b.viewport, 20);
        const userEmail = null; // Public client telemetry is untrusted; never attribute an email supplied by the caller.
        const recent = Array.isArray(b.recent) ? b.recent.slice(0, 8).map((r) => clip(r, 300)) : [];

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const nowIso = new Date().toISOString();

        let existing: { occurrences: number | null; last_emailed: string | null } | null = null;
        try {
          const { data } = await supabaseAdmin
            .from("site_error_events")
            .select("occurrences,last_emailed")
            .eq("fingerprint", fingerprint)
            .maybeSingle();
          existing = data;
        } catch (e) {
          console.error("[report-error] DB read failed:", e);
        }

        const occurrences = (existing?.occurrences ?? 0) + 1;
        const lastEmailed = existing?.last_emailed ? new Date(existing.last_emailed).getTime() : 0;
        const shouldEmail = Date.now() - lastEmailed >= REALERT_AFTER_MS;

        let emailed = false;
        if (shouldEmail) {
          try {
            emailed = await sendUserErrorEmail({
              fingerprint,
              count: occurrences,
              message,
              kind,
              pageUrl,
              userAgent,
              viewport,
              stack,
              userEmail,
              recent,
            });
          } catch (e) {
            console.error("[report-error] email failed:", e);
          }
        }

        try {
          if (existing) {
            // An existing report keeps its first-recorded details: a public
            // caller who matches the fingerprint can only bump the counters.
            await supabaseAdmin
              .from("site_error_events")
              .update({
                occurrences,
                last_seen: nowIso,
                last_emailed: emailed ? nowIso : existing.last_emailed ?? null,
              })
              .eq("fingerprint", fingerprint);
          } else {
            await supabaseAdmin.from("site_error_events").insert({
              fingerprint,
              kind,
              message,
              stack,
              page_url: pageUrl,
              user_agent: userAgent,
              viewport,
              user_email: userEmail,
              recent: recent as never,
              occurrences,
              first_seen: nowIso,
              last_seen: nowIso,
              last_emailed: emailed ? nowIso : null,
            });
          }
        } catch (e) {
          console.error("[report-error] DB write failed:", e);
        }

        return json({ ok: true });
      },
    },
  },
});
