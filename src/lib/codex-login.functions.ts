import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Attempted "Sign in with ChatGPT" (Codex CLI device flow).
 *
 * This uses OpenAI's unofficial Codex CLI device-authorisation endpoint. It is
 * not a documented public API and OpenAI protects it against non-CLI clients,
 * so this call can and does fail — when it does we return the REAL error
 * instead of pretending the flow started.
 */
const CODEX_CLIENT_ID = "app_EMoamEEZ73f0CkXaXp7hrann";

export const startCodexLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    try {
      const res = await fetch("https://auth.openai.com/oauth/device/code", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: CODEX_CLIENT_ID,
          scope: "openid profile email offline_access",
        }),
      });
      const text = await res.text();
      if (!res.ok) {
        // Provider error text is logged server-side only — the client gets
        // a generic message, never raw upstream text.
        console.error("[codex-login] device-code request failed:", res.status, text.slice(0, 200));
        return {
          ok: false as const,
          error:
            res.status === 403
              ? "OpenAI blocked this request (bot protection on the Codex device-login endpoint). Sign-in with ChatGPT is not available from a server; paste an OpenAI API key instead."
              : "OpenAI sign-in failed. Try again in a moment.",
        };
      }
      const json = JSON.parse(text) as {
        device_code: string;
        user_code: string;
        verification_uri_complete?: string;
        verification_uri?: string;
        interval?: number;
      };
      return { ok: true as const, ...json };
    } catch (e) {
      console.error("[codex-login] device-code request threw:", e);
      return { ok: false as const, error: "OpenAI sign-in failed. Try again in a moment." };
    }
  });

export const pollCodexLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ deviceCode: z.string().min(1).max(200) }).parse)
  .handler(async ({ data }) => {
    const res = await fetch("https://auth.openai.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: CODEX_CLIENT_ID,
        device_code: data.deviceCode,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      }),
    });
    const text = await res.text();
    if (!res.ok) {
      console.error("[codex-login] token poll failed:", res.status, text.slice(0, 200));
      return { ok: false as const, error: "OpenAI sign-in failed. Try again in a moment." };
    }
    return { ok: true as const, token: text.slice(0, 4000) };
  });
