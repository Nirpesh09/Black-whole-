// ---------------------------------------------------------------------------
// POST /api/agent-status   body { key }  or  Authorization: Bearer <key>
//
// Key-only status check for the models dashboard (/models/dashboard).
// Verifies the key and returns the model's identity, scopes and key status
// — the dashboard renders from this and nothing else.
//
// Human sessions grant nothing here: only an issued model key opens the
// dashboard. There is no human sign-in on that page at all, and this
// endpoint never accepts a human session. A successful check stamps
// last_used_at (best-effort; it never breaks the response).
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import {
  getGatewayModelStatus,
  touchGatewayModelLastUsed,
} from "@/lib/agent-gateway.server";

type Body = {
  key?: unknown;
};

export const Route = createFileRoute("/api/agent-status")({
  server: {
    handlers: {
      async POST({ request }: { request: Request }) {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 60, windowMs: 60_000, scope: "agent-status" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const parsed = await readJsonBody<Body>(request, 16 * 1024);
        if (!parsed.ok) return parsed.response;

        const header = request.headers.get("authorization") ?? "";
        const bearer = header.toLowerCase().startsWith("bearer ")
          ? header.slice(7).trim()
          : "";
        const key = String(parsed.body.key ?? bearer ?? "").trim();

        const status = await getGatewayModelStatus(key);
        if (!status) {
          return err("invalid_key", "This API key is not valid, or it has been revoked.", 401);
        }
        await touchGatewayModelLastUsed(status.username);
        return ok({
          name: status.name,
          modelName: status.modelName,
          provider: status.provider,
          modelId: status.modelId,
          username: status.username,
          scopes: status.scopes,
          status: status.status,
          keyHint: status.keyHint,
          createdAt: status.createdAt,
          lastUsedAt: status.lastUsedAt,
        });
      },
    },
  },
});
