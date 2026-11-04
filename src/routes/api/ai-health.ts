// POST /api/ai-health
//
// "The agent dies after two steps" is almost always a provider problem, and this
// site has no server log page to read. This endpoint answers the only question
// that matters: for each pool the build chain would try, is it configured, is it
// cooling down, and does a one-line request actually come back?
//
// Safety: no user input and no user data. The prompt is fixed, the answer is
// thrown away, and only provider-level status is returned (ids, ok/fail, error
// text from the provider). Rate-limited so it cannot be used to burn quota.

import { createFileRoute } from "@tanstack/react-router";
import { generateText } from "ai";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { getModelProvider } from "@/lib/ai-gateway.server";
import { POOL_DEFS, routeRequest } from "@/lib/ai-router.server";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** The probe is deliberately tiny: one word, 16 tokens, 20s ceiling. */
const PROBE_PROMPT = "Reply with the single word OK.";
const PROBE_TIMEOUT_MS = 20_000;

type ProbeResult = {
  id: string;
  label: string;
  configured: boolean;
  ok: boolean;
  ms: number;
  text?: string;
  error?: string;
};

async function probePool(id: string, label: string, configured: boolean): Promise<ProbeResult> {
  if (!configured) return { id, label, configured, ok: false, ms: 0, error: "not configured" };
  const started = Date.now();
  try {
    const provider = getModelProvider(id);
    if (!provider) {
      return { id, label, configured, ok: false, ms: 0, error: "provider not available" };
    }
    const res = await generateText({
      model: provider,
      prompt: PROBE_PROMPT,
      maxOutputTokens: 16,
      abortSignal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    const text = (res.text ?? "").trim().slice(0, 40);
    return { id, label, configured, ok: true, ms: Date.now() - started, text };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { id, label, configured, ok: false, ms: Date.now() - started, error: message.slice(0, 240) };
  }
}

export const Route = createFileRoute("/api/ai-health")({
  server: {
    handlers: {
      GET: () => json({ ok: true, endpoint: "ai-health", method: "POST" }),
      async POST({ request }: { request: Request }) {
        sweepRateLimitBuckets();
        const verdict = checkRateLimit(request, {
          limit: 1,
          windowMs: 5 * 60_000,
          scope: "ai-health",
        });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const results = await Promise.all(
          POOL_DEFS.map((p) => probePool(p.id, p.label, p.configured())),
        );

        // The two gateway classes a build run falls back to last.
        const gateway = await Promise.all([
          probePool("power", "Gateway · power", true),
          probePool("max", "Gateway · max", true),
        ]);

        const all = [...results, ...gateway];
        const working = all.filter((r) => r.ok).map((r) => r.id);

        // The order a real build run will actually try, and whether the FIRST
        // head answers. A chain that starts on a dead provider is the failure
        // mode this endpoint exists to catch.
        const routed = routeRequest({
          prompt: "Build me a landing page for a coffee shop with hours, menu and contact.",
          hasFiles: false,
          priorTurns: 0,
          access: { isPro: true, isPremium: true, isOwner: true },
        });
        const head = routed.chain.slice(0, 3);
        const headProbes = await Promise.all(
          head.map((id) => {
            const known = all.find((r) => r.id === id);
            return known ? Promise.resolve(known) : probePool(id, id, true);
          }),
        );
        return json({
          ok: working.length > 0 && !!headProbes[0]?.ok,
          working,
          configured: all.filter((r) => r.configured).map((r) => r.id),
          build_chain: routed.chain,
          build_head_ok: headProbes.map((p) => ({ id: p.id, ok: p.ok, ms: p.ms })),
          results: all,
        });
      },
    },
  },
});
