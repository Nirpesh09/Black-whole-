// POST /api/razorpay-sweep   (header: x-sweep-key: <AGENT_SCHED_SECRET | WATCH_SECRET>)
//
// Cron entry point for the Razorpay lifecycle jobs (audit 7.3 / 5.6).
// Ticked once a day by an external scheduler, it:
//   1. sweeps expired subscriptions to free (one-time 1-month grants never
//      auto-renew, so nothing else ever flips them back), and
//   2. retries failed Razorpay fulfilments queued in payment_reconciliation.
// Auth: same shared-secret pattern as /api/agent-scheduler — a secret only
// the scheduler and this server hold. The caller is never trusted with user
// data: both jobs re-derive everything from server-side tables.

import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import {
  retryFailedRazorpayFulfilments,
  sweepExpiredSubscriptions,
} from "@/lib/razorpay.server";

function sweepKeyOk(provided: string | undefined): boolean {
  const expected = process.env.AGENT_SCHED_SECRET || process.env.WATCH_SECRET || "";
  if (!expected || !provided || provided.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
  } catch {
    return false;
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const Route = createFileRoute("/api/razorpay-sweep")({
  server: {
    handlers: {
      GET: () => json({ ok: true, endpoint: "razorpay-sweep", method: "POST" }),
      async POST({ request }: { request: Request }) {
        if (!sweepKeyOk(request.headers.get("x-sweep-key") ?? undefined)) {
          return json({ error: "unauthorized" }, 401);
        }

        // Secret-gated, but a leaked key must not allow unlimited ticks:
        // 10/min is far above the once-a-day schedule.
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, {
          limit: 10,
          windowMs: 60_000,
          scope: "razorpay-sweep",
        });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const [sweep, retry] = await Promise.all([
          sweepExpiredSubscriptions(),
          retryFailedRazorpayFulfilments(),
        ]);
        return json({ swept: sweep.swept, sweepError: sweep.error ?? null, ...retry });
      },
    },
  },
});
