// ---------------------------------------------------------------------------
// /api/router-check — proof that automatic model selection works, and named
// evidence when it does not.
//
// POST with x-router-secret (automation), or GET while signed in as staff and
// open it in the browser: /api/router-check?prompt=why%20does%20chat%20fail
//
// It classifies the prompt exactly as a live run does, prints the ordered
// provider chain, then STREAMS each candidate in order. Streaming matters:
// Pollinations answers 200 to a buffered call and 401 to a streamed one, so a
// buffered probe can report a provider healthy while every real run on it dies.
// Every attempt is recorded with its timing and its failure reason.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { streamText } from "ai";
import { classifyRoute, routeRequest, noteProviderFailure, noteProviderSuccess } from "@/lib/ai-router.server";
import { getModelProvider } from "@/lib/ai-gateway.server";
import { ok, err, readJsonBody } from "@/lib/api";
import { userClientFromRequest } from "@/lib/agent-auth.server";

type Attempt = {
  provider: string;
  ok: boolean;
  ms: number;
  text?: string;
  error?: string;
};

const SECRET_HEADER = "x-router-secret";

/** The secret header, or a signed-in staff session. */
async function authorize(request: Request): Promise<Response | null> {
  const expected = process.env.ROUTER_CHECK_SECRET ?? process.env.WATCH_SECRET ?? null;
  if (expected && request.headers.get(SECRET_HEADER) === expected) return null;

  const supabase = userClientFromRequest(request);
  const { data: auth } = await supabase.auth.getUser();
  if (!auth?.user) {
    return err("unauthorized", "Sign in as the owner, or send x-router-secret.", 401);
  }
  const { getStaffRole } = await import("@/lib/staff.server");
  const role = await getStaffRole(supabase, auth.user.id);
  if (role !== "owner" && role !== "admin" && role !== "super_admin") {
    return err("forbidden", "Owner only.", 403);
  }
  return null;
}

async function run(request: Request): Promise<Response> {
  const denied = await authorize(request);
  if (denied) return denied;

  const isGet = request.method === "GET";
  let prompt = "";
  let probe = true;
  let hasFiles = true;
  let reasoning: "standard" | "deep" | "expert" = "standard";

  if (isGet) {
    const url = new URL(request.url);
    prompt = (url.searchParams.get("prompt") ?? "").trim();
    probe = url.searchParams.get("probe") !== "false";
    hasFiles = url.searchParams.get("hasFiles") !== "false";
  } else {
    const parsed = await readJsonBody<{
      prompt?: string;
      reasoning?: string;
      hasFiles?: boolean;
      probe?: boolean;
    }>(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;
    prompt = (body.prompt ?? "").trim();
    probe = body.probe !== false;
    hasFiles = body.hasFiles ?? true;
    if (body.reasoning === "deep" || body.reasoning === "expert") reasoning = body.reasoning;
  }

  if (!prompt) {
    return err(
      "bad_request",
      "Add ?prompt=... to the URL, or POST a JSON body with a prompt field.",
      400,
    );
  }

  const routeClass = classifyRoute({ prompt, hasFiles, priorTurns: 2 });
  const routed = routeRequest({
    prompt,
    hasFiles,
    priorTurns: 2,
    reasoning,
    access: { isPro: true, isPremium: true, isOwner: true },
  });

  const base = {
    prompt,
    routeClass,
    price: routed.price,
    chosenProvider: routed.modelId,
    chain: routed.chain,
  };

  // probe=false answers the routing question without spending a model call.
  if (!probe) return ok({ ...base, served: false as const });

  const attempts: Attempt[] = [];
  let served: { provider: string; text: string } | null = null;

  for (const provider of routed.chain) {
    const started = Date.now();
    try {
      const model = getModelProvider(provider);
      const result = streamText({
        model,
        prompt: `Reply with exactly one short sentence confirming you are serving this request. Request: ${prompt.slice(0, 400)}`,
        maxOutputTokens: 120,
      });
      let text = "";
      for await (const chunk of result.textStream) {
        text += chunk;
        if (text.length > 200) break;
      }
      const trimmed = text.trim().slice(0, 300);
      if (!trimmed) throw new Error("stream produced no text (reasoning-only or empty)");
      attempts.push({ provider, ok: true, ms: Date.now() - started, text: trimmed });
      noteProviderSuccess(provider);
      served = { provider, text: trimmed };
      break;
    } catch (e) {
      attempts.push({
        provider,
        ok: false,
        ms: Date.now() - started,
        error: e instanceof Error ? e.message.slice(0, 240) : "failed",
      });
      noteProviderFailure(provider);
    }
  }

  return ok({
    ...base,
    attempts,
    served: !!served,
    servedBy: served?.provider ?? null,
    text: served?.text ?? null,
  });
}

export const Route = createFileRoute("/api/router-check")({
  server: {
    handlers: {
      GET: ({ request }: { request: Request }) => run(request),
      POST: ({ request }: { request: Request }) => run(request),
    },
  },
});
