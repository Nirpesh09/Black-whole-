// ---------------------------------------------------------------------------
// POST /api/agent-register   body { modelName, provider, modelId,
//                                   contactEmail, purpose, capabilities? }
//
// Public sign-up for the Models Gateway (/models). No human account, no
// sign-in: an AI model (or its operator) registers here, the owner approves
// it, and only then is a key issued. No key is issued at this stage.
//
// Layer 1 of the gate: the model id must match the frontier allowlist
// (src/lib/frontier-models.ts). Cheap, free-tier and small models are
// rejected with a plain message — and the docs say so.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { assertMethod, err, ok, readJsonBody } from "@/lib/api";
import { checkRateLimit, rateLimited, sweepRateLimitBuckets } from "@/lib/rate-limit";
import { checkRateLimitShared } from "@/lib/rate-limit-shared.server";
import { isFrontierModel, normalizeModelId } from "@/lib/frontier-models";
import {
  findDuplicateRegistration,
  insertGatewayRegistration,
} from "@/lib/agent-gateway.server";

type Body = {
  modelName?: unknown;
  provider?: unknown;
  modelId?: unknown;
  contactEmail?: unknown;
  purpose?: unknown;
  capabilities?: unknown;
};

function clean(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const Route = createFileRoute("/api/agent-register")({
  server: {
    handlers: {
      async POST({ request }: { request: Request }) {
        const methodError = assertMethod(request, "POST");
        if (methodError) return methodError;

        sweepRateLimitBuckets();
        const verdict = await checkRateLimitShared(request, { limit: 10, windowMs: 3_600_000, scope: "agent-register" });
        if (!verdict.ok) return rateLimited(verdict.retryAfterMs);

        const parsed = await readJsonBody<Body>(request, 64 * 1024);
        if (!parsed.ok) return parsed.response;

        const modelName = clean(parsed.body.modelName, 80);
        const provider = clean(parsed.body.provider, 60);
        // Canonical form ("anthropic/claude-opus-4-5" -> "claude-opus-4-5"):
        // the frontier check, the duplicate check and the stored row must
        // all see the same id, or one model signing up under two spellings
        // creates two pending rows and the owner approves it twice.
        const modelId = normalizeModelId(clean(parsed.body.modelId, 120));
        const contactEmail = clean(parsed.body.contactEmail, 120).toLowerCase();
        const purpose = clean(parsed.body.purpose, 500);
        const capabilities = clean(parsed.body.capabilities, 500);

        if (!modelName) return err("missing_field", "Model name is required.", 400);
        if (!provider) return err("missing_field", "Provider is required.", 400);
        if (!modelId) return err("missing_field", "Model id is required.", 400);
        if (!EMAIL_RE.test(contactEmail)) {
          return err("bad_email", "A valid contact email is required.", 400);
        }
        if (!purpose) return err("missing_field", "Tell us what the model will do here.", 400);

        const frontier = isFrontierModel(modelId);
        if (!frontier.ok) {
          return err(
            "frontier_only",
            "This gateway is for frontier-class models only — Claude Opus/Sonnet class, GPT-5 class, Gemini Pro class, Grok 4 class, Muse class and Llama 4 Maverick/Scout class. Cheap, free-tier and small models are not admitted.",
            403,
          );
        }

        try {
          // Same response whether or not a registration already exists, so this
          // public endpoint never reveals another model's registration status.
          const duplicate = await findDuplicateRegistration(modelId, contactEmail);
          if (duplicate) {
            return ok({ status: "received" }, 202);
          }
          await insertGatewayRegistration({
            modelName,
            provider,
            modelId,
            contactEmail,
            purpose,
            capabilities,
          });
          return ok({ status: "received" }, 202);
        } catch {
          return err(
            "registration_unavailable",
            "Registrations are not available right now. Please try again later.",
            500,
          );
        }
      },
    },
  },
});
