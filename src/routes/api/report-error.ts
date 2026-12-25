// POST /api/report-error
//
// Called automatically from every visitor's browser when a JS error, unhandled
// rejection or failed request happens (see src/lib/user-error-reporter.ts).
// Public by necessity, so it is defensive: strict rate limits, size caps, noise
// filtering, and de-duplication so one bug hitting 1,000 users sends ONE email.
import { createFileRoute } from "@tanstack/react-router";
import { createHash } from "node:crypto";
import { rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { assertMethod } from "@/lib/api";
import { publicErrorSummary } from "@/lib/public-error-summary";
import { sendUserErrorEmail } from "@/lib/site-alert.server";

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

export const Route = createFileRoute("/api/report-error")({
  server: {
    handlers: {
      async POST({ request }: { request: Request }) {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        // Per-IP: a single browser in a render loop must not hammer us.
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, {
          limit: 20,
          windowMs: 60_000,
          scope: "report-error",
        });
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

        if (!b || typeof b !== "object" || Array.isArray(b)) return json({ error: "invalid report" }, 400);
        const rawMessage = clip(b.message, 500).trim();
        if (!rawMessage) return json({ ok: true, ignored: "empty" });
        if (NOISE.some((re) => re.test(rawMessage))) return json({ ok: true, ignored: "noise" });
        const summary = publicErrorSummary(rawMessage, clip(b.pageUrl, 500));
        if (!summary) return json({ ok: true, ignored: "private-or-invalid-route" });
        const { kind, message, path, pageUrl } = summary;
        const fingerprint = createHash("sha256")
          .update(`browser|${kind}|${message}|${path}`)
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

        // No stack, user-agent, viewport, account address, recent breadcrumbs or raw error text from public requests.
        const stack = "";
        const userAgent = "";
        const viewport = "";
        const userEmail = null;
        const recent: string[] = [];

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const nowIso = new Date().toISOString();

        // Public reports are unverified. Only a successful first insert
        // can schedule an alert. Concurrent reports cannot change counters,
        // timestamps, or trigger further email for a saved fingerprint.
        const { error } = await supabaseAdmin.from("site_error_events").insert({
          fingerprint,
          kind,
          message,
          stack,
          page_url: pageUrl,
          user_agent: userAgent,
          viewport,
          user_email: userEmail,
          recent: recent as never,
          occurrences: 1,
          first_seen: nowIso,
          last_seen: nowIso,
          last_emailed: null,
        });
        if (error) {
          if (error.code !== "23505") console.error("[report-error] Could not save public report",error.code);
          return json({ ok: true });
        }
        try {
          const emailed = await sendUserErrorEmail({
            fingerprint, count: 1, message, kind, pageUrl, userAgent, viewport, stack, userEmail, recent,
          });
          if (emailed) {
            await supabaseAdmin.from("site_error_events").update({last_emailed:nowIso})
              .eq("fingerprint",fingerprint).eq("first_seen",nowIso).is("last_emailed",null);
          }
        } catch (e) {
          console.error("[report-error] Email failed", e);
        }

        return json({ ok: true });
      },
    },
  },
});
