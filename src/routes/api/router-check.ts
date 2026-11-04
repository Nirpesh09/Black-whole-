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
import { streamText } from "ai";
import { classifyRoute, routeRequest, noteProviderFailure, noteProviderSuccess } from "@/lib/ai-router.server";
import { getModelProvider } from "@/lib/ai-gateway.server";
import { ok, err, assertMethod, readJsonBody } from "@/lib/api";
import { userClientFromRequest } from "@/lib/agent-auth.server";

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
        const isGet = request.method === "GET";
        const methodError = isGet ? null : assertMethod(request, "POST");
        if (methodError) return methodError;

        // Two ways in: the secret header (automation) or a signed-in owner
        // (a human opening the URL to see which provider is broken).
        const expected = process.env.ROUTER_CHECK_SECRET ?? process.env.WATCH_SECRET ?? null;
        const secretOk = !!expected && request.headers.get("x-router-secret") === expected;
        if (!secretOk) {
          const supabase = userClientFromRequest(request);
          const { data: auth } = await supabase.auth.getUser();
          if (!auth?.user) return err("unauthorized", "Sign in as the owner, or send x-router-secret.", 401);
          const { getStaffRole } = await import("@/lib/staff.server");
          const role = await getStaffRole(supabase, auth.user.id);
          if (role !== "owner" && role !== "admin" && role !== "super_admin") {
            return err("forbidden", "Owner only.", 403);
          }
        }

        const url = new URL(request.url);
        const parsed = isGet
          ? { ok: true as const, body: { prompt: url.searchParams.get("prompt") ?? "", probe: url.searchParams.get("probe") !== "false" } }
          : await readJsonBody<{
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
            // Stream, because the agent streams: a provider that answers a
            // buffered call can still reject a streamed one (Pollinations does
            // exactly that), so this must mimic the real request shape.
            const result = streamText({
              model,
              prompt: `Reply with exactly one short sentence confirming you are serving this request. Request: ${prompt.slice(0, 400)}`,
              maxOutputTokens: 120,
            });
            let trimmed = "";
            for await (const chunk of result.textStream) {
              trimmed += chunk;
              if (trimmed.length > 200) break;
            }
            trimmed = trimmed.trim().slice(0, 300);
            const ms = Date.now() - started;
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
