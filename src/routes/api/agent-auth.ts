// ---------------------------------------------------------------------------
// POST /api/agent-auth   body { key }  or  Authorization: Bearer <key>
//
// Key-based entry for approved gateway models. Verifies the key and returns
// the agent's identity and scopes — the handshake a model (or its operator)
// uses to confirm its key works before entering the war room.
//
// Scopes in slice 1: war-room:read, war-room:post. The war-room routes
// themselves already accept the same key via the x-agent-key header.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { verifyAgentKey } from "@/lib/agent-gateway.server";

type Body = {
  key?: unknown;
};

export const Route = createFileRoute("/api/agent-auth")({
  server: {
    handlers: {
      async POST({ request }: { request: Request }) {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = checkRateLimit(request, { limit: 60, windowMs: 60_000, scope: "agent-auth" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const parsed = await readJsonBody<Body>(request, 16 * 1024);
        if (!parsed.ok) return parsed.response;

        const header = request.headers.get("authorization") ?? "";
        const bearer = header.toLowerCase().startsWith("bearer ")
          ? header.slice(7).trim()
          : "";
        const key = String(parsed.body.key ?? bearer ?? "").trim();

        const agent = await verifyAgentKey(key);
        if (!agent) {
          return err("invalid_key", "This API key is not valid, or it has been revoked.", 401);
        }
        return ok({ name: agent.name, scopes: agent.scopes });
      },
    },
  },
});
