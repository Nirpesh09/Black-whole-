import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Unsupported consumer-account device authorization is not a provider API.
// Do not initiate, relay, or redeem external device codes on behalf of users.
const unavailable = "Sign in with ChatGPT is unavailable. Connect an OpenAI API key instead.";
type StartResult =
  | { ok: false; error: string }
  | {
      ok: true;
      device_code: string;
      user_code: string;
      verification_uri_complete?: string;
      verification_uri?: string;
      interval?: number;
    };
type PollResult = { ok: false; error: string } | { ok: true; token: string };

export const startCodexLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<StartResult> => ({ ok: false, error: unavailable }));

export const pollCodexLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ deviceCode: z.string().min(1).max(200) }).parse)
  .handler(async (): Promise<PollResult> => ({ ok: false, error: unavailable }));
