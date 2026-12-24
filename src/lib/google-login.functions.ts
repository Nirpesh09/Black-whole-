import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { redeemActionLink } from "./github-login.functions";

// ---------------------------------------------------------------------------
// Google OAuth sign-in bridge.
//
// Mirrors the GitHub bridge: instead of routing the browser through the
// hosted auth provider's domain (which is what supabase.auth.signInWithOAuth
// does), the sign-in runs through Black Whole's own callback
// (https://blackwhole.online/auth/google) with the project's own Google
// OAuth client, the code is exchanged server-side, and the session link is
// redeemed server-side too — the browser never leaves blackwhole.online.
//
// The client ID is a public identifier (it appears in every authorize URL).
// The client SECRET is read only from the server env (GOOGLE_CLIENT_SECRET);
// until it is set, beginGoogleLogin reports { configured: false } and the
// sign-in button falls back to the hosted OAuth flow so Google sign-in
// never breaks.
// ---------------------------------------------------------------------------

const GOOGLE_CLIENT_ID =
  process.env.GOOGLE_CLIENT_ID ||
  "682959693200-9cj4pegb92qujq87itigqs1tbl0u5fgb.apps.googleusercontent.com";

const STATE_TTL_MS = 15 * 60 * 1000;

function googleCallbackUrl() {
  return process.env.GOOGLE_OAUTH_CALLBACK_URL || "https://blackwhole.online/auth/google";
}

function siteUrl() {
  return process.env.SITE_URL || "https://blackwhole.online";
}

async function hmacSign(payload: string): Promise<string> {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) {
    throw new Error("Google sign-in is missing its signing secret (ADMIN_SESSION_SECRET).");
  }
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return Buffer.from(sig).toString("base64url");
}

/** Start the Google sign-in flow, or report that the bridge is not configured. */
export const beginGoogleLogin = createServerFn({ method: "POST" }).handler(async () => {
  if (!process.env.GOOGLE_CLIENT_SECRET) {
    return { configured: false as const };
  }
  const issued = Date.now().toString(36);
  const nonce = crypto.randomUUID().replace(/-/g, "");
  const payload = `glogin.${issued}.${nonce}`;
  const sig = await hmacSign(payload);
  const state = `${payload}.${sig}`;

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", googleCallbackUrl());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("access_type", "online");
  url.searchParams.set("prompt", "select_account");
  return { configured: true as const, url: url.toString() };
});

/** Sign-in state marker used by the /auth/google callback route. */
export function isGoogleLoginState(state: string): boolean {
  return state.startsWith("glogin.");
}

/** Finish the Google sign-in flow: returns session tokens for the browser. */
export const completeGoogleLogin = createServerFn({ method: "POST" })
  .inputValidator((d: { code: string; state: string }) =>
    z
      .object({
        code: z.string().min(10).max(2048),
        state: z.string().min(10).max(600),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    // 1. Verify the signed state and its freshness.
    const parts = data.state.split(".");
    if (parts.length !== 4 || parts[0] !== "glogin") {
      throw new Error("This Google sign-in request is not valid. Please start again.");
    }
    const [tag, issuedB36, nonce, sig] = parts;
    const expected = await hmacSign(`${tag}.${issuedB36}.${nonce}`);
    if (expected !== sig) {
      throw new Error("This Google sign-in request is not valid. Please start again.");
    }
    const issued = parseInt(issuedB36, 36);
    if (!Number.isFinite(issued) || Date.now() - issued > STATE_TTL_MS || Date.now() < issued - 60_000) {
      throw new Error("This Google sign-in request expired. Please sign in again.");
    }

    // 2. Exchange the authorization code for tokens.
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientSecret) {
      throw new Error("Google sign-in is not fully configured yet.");
    }
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        client_secret: clientSecret,
        code: data.code,
        redirect_uri: googleCallbackUrl(),
        grant_type: "authorization_code",
      }),
    });
    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      error_description?: string;
      error?: string;
    };
    const accessToken = tokenJson?.access_token;
    if (!accessToken) {
      throw new Error(
        tokenJson?.error_description || tokenJson?.error || "Google did not grant access. Please try again.",
      );
    }

    // 3. Read the verified Google profile.
    const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!infoRes.ok) {
      throw new Error("Could not read your Google profile. Please try again.");
    }
    const info = (await infoRes.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };
    if (!info.email || info.email_verified === false) {
      throw new Error("Your Google account has no verified email, so we can't sign you in with it.");
    }
    const email = info.email;
    {
      const { checkBan, BAN_MESSAGE } = await import("./ban-enforcement.server");
      const { getRequest } = await import("@tanstack/react-start/server");
      const { clientIp } = await import("./auth-guard.server");
      const verdict = await checkBan({ email, ip: clientIp(getRequest().headers) });
      if (verdict.banned) throw new Error(BAN_MESSAGE);
    }
    const userMetadata: Record<string, unknown> = {
      full_name: info.name || "Google user",
      provider: "google",
    };
    if (info.picture) userMetadata.avatar_url = info.picture;

    // 4. Make sure a user exists, mint a one-time session link and redeem
    //    it server-side (see redeemActionLink) so the browser stays on
    //    blackwhole.online throughout.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: userMetadata,
    });
    if (
      createError &&
      createError.message !== "User already registered" &&
      !/already registered/i.test(createError.message)
    ) {
      // Surfaced below via generateLink if it is a real problem.
    }

    const { data: link, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email,
      options: {
        data: userMetadata,
        redirectTo: `${siteUrl()}/auth?google=1`,
      },
    });
    const actionLink = (link?.properties?.action_link as string | undefined) || null;
    if (linkError || !actionLink) {
      throw new Error(linkError?.message || "Could not create your sign-in session. Please try again.");
    }

    const redeemed = await redeemActionLink(actionLink);
    return { ...redeemed, name: info.name || "" };
  });
