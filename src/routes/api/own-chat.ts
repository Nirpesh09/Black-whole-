// Chat with Black Whole — the site's own GLM-4-9B model, ChatGPT-style.
//
// POST /api/own-chat { message } -> { reply, source: "own" | "pool" }
//
// 1. The owner's own model first, via runOwnModel (live Gradio page on a
//    Kaggle GPU session). The identity line ("You are Black Whole...") is
//    prepended inside runOwnModel, so the model answers as Black Whole.
// 2. On ANY own-model failure (page down, timeout, bad response) fall back
//    SILENTLY to the site's pool chat backend — the same routed chain the
//    superagent chat uses (resolveRoutedModelId + getModelProvider, walked
//    candidate by candidate) — and return that text with source "pool".
//    The reply is labelled as from Black Whole only when the own model
//    actually served it; the fallback answer carries no own-model label.
//    The failure itself is never surfaced to the user.
import { createFileRoute } from "@tanstack/react-router";
import { generateText } from "ai";
import { z } from "zod";
import { err, ok, readJsonBody } from "@/lib/api";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { runOwnModel } from "@/lib/own-model.server";
import {
  resolveRoutedModelId,
  noteProviderFailure,
  noteProviderSuccess,
} from "@/lib/ai-router.server";
import { getModelProvider, getModelProviderOptions } from "@/lib/ai-gateway.server";

// Product identity for the pool fallback. Same name as the own model —
// this is the assistant on the Black Whole site, not a claim about which
// weights served the answer (that is what `source` is for).
const POOL_SYSTEM =
  "You are Black Whole, the AI assistant on the Black Whole website. " +
  "Your name is Black Whole. If anyone asks who you are or who made you, " +
  "say you are Black Whole, built by Nirpesh. Answer plainly and helpfully.";

const ownChatBodySchema = z.object({
  message: z.string().min(1).max(4000),
});

/**
 * One plain-text answer from the site's pool chat backend — the same routed
 * chain superagent-chat uses, walked candidate by candidate so a failing
 * head provider falls through to the next instead of failing the request.
 * Returns null when every candidate fails.
 */
async function askPool(
  message: string,
  userId: string,
  supabase: ReturnType<typeof userClientFromRequest>,
): Promise<string | null> {
  const [{ data: sub }, { data: isOwner }] = await Promise.all([
    supabase.from("subscriptions").select("status").eq("user_id", userId).maybeSingle(),
    supabase.rpc("is_owner", { _user_id: userId }),
  ]);
  const isPro = (sub as { status?: string } | null)?.status === "pro";
  const routed = resolveRoutedModelId(
    {},
    {
      prompt: message,
      isGame: false,
      hasFiles: false,
      priorTurns: 0,
      access: { isPro, isOwner: !!isOwner },
    },
  );
  const candidates = routed.chain.length > 0 ? routed.chain : [routed.modelId];
  for (const candidate of candidates) {
    const provider = getModelProvider(candidate);
    if (!provider) continue; // unconfigured pool → try next candidate
    try {
      const result = await generateText({
        model: provider,
        system: POOL_SYSTEM,
        messages: [{ role: "user", content: message }],
        providerOptions: getModelProviderOptions(candidate) as never,
        abortSignal: AbortSignal.timeout(120_000),
      });
      const text = result.text?.trim();
      if (!text) continue;
      noteProviderSuccess(candidate);
      return text;
    } catch {
      noteProviderFailure(candidate);
      continue;
    }
  }
  return null;
}

export const Route = createFileRoute("/api/own-chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 10, windowMs: 60_000, scope: "own-chat" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);
        // Same visitor gate as the other chat routes: a signed-in session
        // with a verified cookie passes; a limited session must present a
        // valid Turnstile token per request.
        const { assertVisitorAllowed } = await import("@/lib/site-gate.server");
        const visitorBlock = await assertVisitorAllowed(request);
        if (visitorBlock) return visitorBlock;
        const raw = await readJsonBody<unknown>(request);
        if (!raw.ok) return raw.response;
        const parsed = ownChatBodySchema.safeParse(raw.body);
        if (!parsed.success) return err("invalid_body", "Write a message first.", 422);
        const message = parsed.data.message.trim();
        if (!message) return err("invalid_body", "Write a message first.", 422);

        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return new Response("Unauthorized", { status: 401 });

        // Per-account limit, on top of the per-IP check above (which runs
        // before auth, when no user id exists yet): one account behind many
        // IPs is throttled too. Same 10/min budget, separate scope so the
        // two counters do not double-count each other.
        const userVerdict = await checkRateLimitShared(request, {
          limit: 10,
          windowMs: 60_000,
          scope: "own-chat-user",
          identity: user.id,
        });
        if (!userVerdict.ok) return rateLimited(userVerdict.retryAfterMs);

        // 1. The owner's own model first.
        const own = await runOwnModel("bw-glm-9b", message);
        if (own) return ok({ reply: own, source: "own" as const });

        // 2. Silent fallback to the pool backend — never surface the failure.
        const pooled = await askPool(message, user.id, supabase);
        if (pooled) return ok({ reply: pooled, source: "pool" as const });

        return err(
          "no_answer",
          "Black Whole could not answer right now. Try again in a little while.",
          503,
        );
      },
    },
  },
});
