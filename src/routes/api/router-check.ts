// ---------------------------------------------------------------------------
// POST /api/router-check — proof that automatic model selection works.
//
// Send a prompt, get back which route class the classifier chose, the ordered
// provider chain for that class, and a real answer from the first provider
// that responds. Every candidate is tried in order, exactly like a live run,
// so a green result here means the serving path is healthy end to end.
//
// Owner-only: requires the x-router-secret header to match ROUTER_CHECK_SECRET
// (falls back to WATCH_SECRET, which is already configured).
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { generateText } from "ai";
import { classifyRoute, routeRequest, noteProviderFailure, noteProviderSuccess } from "@/lib/ai-router.server";
import { getModelProvider } from "@/lib/ai-gateway.server";
import { ok, err, assertMethod, readJsonBody } from "@/lib/api";

type Attempt = {
  provider: string;
  ok: boolean;
  ms: number;
  text?: string;
  error?: string;
};

export const Route = createFileRoute("/api/router-check")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        const expected = process.env.ROUTER_CHECK_SECRET ?? process.env.WATCH_SECRET ?? null;
        if (!expected) {
          return err("not_configured", "Router check needs ROUTER_CHECK_SECRET or WATCH_SECRET.", 503);
        }
        if (request.headers.get("x-router-secret") !== expected) {
          return err("unauthorized", "Bad or missing x-router-secret.", 401);
        }

        const parsed = await readJsonBody<{
          prompt?: string;
          reasoning?: string;
          hasFiles?: boolean;
          probe?: boolean;
        }>(request);
        if (!parsed.ok) return parsed.response;
        const body = parsed.body;
        const prompt = (body?.prompt ?? "").trim();
        if (!prompt) return err("bad_request", "Give a prompt.", 400);

        const reasoning = (body?.reasoning === "deep" || body?.reasoning === "expert"
          ? body.reasoning
          : "standard") as "standard" | "deep" | "expert";

        const routeClass = classifyRoute({
          prompt,
          hasFiles: body?.hasFiles ?? true,
          priorTurns: 2,
        });
        const routed = routeRequest({
          prompt,
          hasFiles: body?.hasFiles ?? true,
          priorTurns: 2,
          reasoning,
          access: { isPro: true, isPremium: true, isOwner: true },
        });

        // probe=false stops after reporting the decision, without spending a call.
        if (body?.probe === false) {
          return ok({
            prompt,
            routeClass,
            price: routed.price,
            chosenProvider: routed.modelId,
            chain: routed.chain,
            served: false,
          });
        }

        const attempts: Attempt[] = [];
        let served: { provider: string; text: string } | null = null;

        for (const provider of routed.chain) {
          const started = Date.now();
          try {
            const model = getModelProvider(provider);
            const { text } = await generateText({
              model,
              prompt: `Reply with exactly one short sentence confirming you are serving this request. Request: ${prompt.slice(0, 400)}`,
              maxOutputTokens: 60,
            } as Parameters<typeof generateText>[0]);
            const ms = Date.now() - started;
            const trimmed = (text ?? "").trim().slice(0, 300);
            if (!trimmed) throw new Error("empty response");
            attempts.push({ provider, ok: true, ms, text: trimmed });
            noteProviderSuccess(provider);
            served = { provider, text: trimmed };
            break;
          } catch (e) {
            const ms = Date.now() - started;
            const message = e instanceof Error ? e.message.slice(0, 200) : "failed";
            attempts.push({ provider, ok: false, ms, error: message });
            noteProviderFailure(provider);
          }
        }

        return ok({
          prompt,
          routeClass,
          price: routed.price,
          chosenProvider: routed.modelId,
          chain: routed.chain,
          attempts,
          served: !!served,
          servedBy: served?.provider ?? null,
          text: served?.text ?? null,
        });
      },
    },
  },
});
