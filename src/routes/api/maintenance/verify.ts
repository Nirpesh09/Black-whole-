// ---------------------------------------------------------------------------
// GET /api/maintenance/verify?t=<token>
//
// Tells the gate whether an access link is still good. Kept separate from the
// page because the signature must be checked with the server's secret: the
// browser is never trusted to decide that a link is valid.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { ok, err, assertMethod } from "@/lib/api";
import { verifyAccessToken } from "@/lib/maintenance-access.server";

export const Route = createFileRoute("/api/maintenance/verify")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const methodError = assertMethod(request, "GET");
        if (methodError) return methodError;

        const token = new URL(request.url).searchParams.get("t");
        if (!token) return err("missing_token", "No access token supplied.", 400);

        const check = verifyAccessToken(token);
        return ok({
          valid: check.valid,
          expiresAt: check.expiresAt ? new Date(check.expiresAt).toISOString() : null,
          reason: check.valid ? undefined : check.reason,
        });
      },
    },
  },
});
