import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// ---------------------------------------------------------------------------
// GitHub OAuth sign-in bridge.
//
// The site's Supabase auth is Lovable-managed and its GitHub provider cannot
// be enabled from the auth dashboard, so the sign-in button cannot use
// supabase.auth.signInWithOAuth({ provider: "github" }). Instead we reuse the
// GitHub OAuth App that the account-connector feature already registered
// (GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET secrets, callback
// https://blackwhole.online/auth/github):
//
//   1. beginGithubLogin  — builds the GitHub authorize URL with a signed
//      "login.<issued>.<nonce>.<hmac>" state (HMAC with ADMIN_SESSION_SECRET,
//      valid for 15 minutes; no DB row needed) and scope user:email.
//   2. GitHub redirects back to /auth/github, where the route sees the
//      "login." state prefix and calls completeGithubLogin instead of the
//      connector's completeGithubOAuth.
//   3. completeGithubLogin exchanges the code, reads the GitHub profile and
//      verified email, makes sure a Supabase user exists, generates a one-time
//      magic link server-side (never emailed) and hands the action link back
//      to the browser, which redirects to it to complete the session.
// ---------------------------------------------------------------------------

const STATE_TTL_MS = 15 * 60 * 1000;

function githubOAuthEnv() {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId) {
    throw new Error(
      "GitHub sign-in is not configured yet — ask the team to add the GITHUB_CLIENT_ID secret.",
    );
  }
  return { clientId, clientSecret };
}

function githubCallbackUrl() {
  return process.env.GITHUB_OAUTH_CALLBACK_URL || "https://blackwhole.online/auth/github";
}

function siteUrl() {
  return process.env.SITE_URL || "https://blackwhole.online";
}

async function hmacSign(payload: string): Promise<string> {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) {
    throw new Error("GitHub sign-in is missing its signing secret (ADMIN_SESSION_SECRET).");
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

/** Start the GitHub sign-in flow: returns the GitHub authorize URL. */
export const beginGithubLogin = createServerFn({ method: "POST" })
  .handler(async () => {
    const { clientId } = githubOAuthEnv();
    const issued = Date.now().toString(36);
    const nonce = crypto.randomUUID().replace(/-/g, "");
    const payload = `login.${issued}.${nonce}`;
    const sig = await hmacSign(payload);
    const state = `${payload}.${sig}`;

    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", githubCallbackUrl());
    url.searchParams.set("scope", "user:email read:user");
    url.searchParams.set("state", state);
    return { url: url.toString() };
  });

/** Sign-in state marker used by the /auth/github callback route. */
export function isGithubLoginState(state: string): boolean {
  return state.startsWith("login.");
}

/** Finish the GitHub sign-in flow: returns a one-time session action link. */
export const completeGithubLogin = createServerFn({ method: "POST" })
  .inputValidator((d: { code: string; state: string }) =>
    z
      .object({
        code: z.string().min(10).max(600),
        state: z.string().min(10).max(600),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    // 1. Verify the signed state and its freshness.
    const parts = data.state.split(".");
    if (parts.length !== 4 || parts[0] !== "login") {
      throw new Error("This GitHub sign-in request is not valid. Please start again.");
    }
    const [tag, issuedB36, nonce, sig] = parts;
    const expected = await hmacSign(`${tag}.${issuedB36}.${nonce}`);
    if (expected !== sig) {
      throw new Error("This GitHub sign-in request is not valid. Please start again.");
    }
    const issued = parseInt(issuedB36, 36);
    if (!Number.isFinite(issued) || Date.now() - issued > STATE_TTL_MS || Date.now() < issued - 60_000) {
      throw new Error("This GitHub sign-in request expired. Please sign in again.");
    }

    // 2. Exchange the authorization code for an access token.
    const { clientId, clientSecret } = githubOAuthEnv();
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code: data.code,
        redirect_uri: githubCallbackUrl(),
      }),
    });
    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      error_description?: string;
    };
    const accessToken = tokenJson?.access_token;
    if (!accessToken) {
      throw new Error(tokenJson?.error_description || "GitHub did not grant access. Please try again.");
    }

    // 3. Read the GitHub profile and the primary verified email.
    const ghHeaders = {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "black-whole",
    };
    const [userRes, emailsRes] = await Promise.all([
      fetch("https://api.github.com/user", { headers: ghHeaders }),
      fetch("https://api.github.com/user/emails", { headers: ghHeaders }),
    ]);
    if (!userRes.ok) {
      throw new Error("Could not read your GitHub profile. Please try again.");
    }
    const ghUser = (await userRes.json()) as {
      login: string;
      name?: string | null;
      email?: string | null;
      avatar_url?: string | null;
    };
    // Only an email GitHub has verified proves mailbox control; the public
    // profile email is never trusted for account matching.
    let email: string | null = null;
    if (emailsRes.ok) {
      const emails = (await emailsRes.json()) as Array<{
        email: string;
        primary: boolean;
        verified: boolean;
      }>;
      const primary =
        emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified);
      email = primary?.email ?? null;
    }
    if (!email) {
      throw new Error(
        "Your GitHub account has no verified email, so we can't sign you in with it.",
      );
    }

    {
      const { checkBan, BAN_MESSAGE } = await import("./ban-enforcement.server");
      const { getRequest } = await import("@tanstack/react-start/server");
      const { clientIp } = await import("./auth-guard.server");
      const verdict = await checkBan({ email, ip: clientIp(getRequest().headers) });
      if (verdict.banned) throw new Error(BAN_MESSAGE);
    }
    const fullName = ghUser?.name || ghUser?.login || "GitHub user";
    const avatarUrl = ghUser?.avatar_url ?? null;
    const userMetadata: Record<string, unknown> = {
      full_name: fullName,
      github_username: ghUser?.login ?? null,
      provider: "github",
    };
    if (avatarUrl) userMetadata.avatar_url = avatarUrl;

    // 4. Make sure a Supabase user exists (first GitHub sign-up), then mint a
    //    one-time magic link and let the browser redeem it for the session.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: userMetadata,
    });
    if (createError && createError.message !== "User already registered" && !/already registered/i.test(createError.message)) {
      // Any other error (e.g. sign-ups disabled) is surfaced below via generateLink.
    }

    const { data: link, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email,
      options: {
        data: userMetadata,
        redirectTo: `${siteUrl()}/auth?github=1`,
      },
    });
    const actionLink = (link?.properties?.action_link as string | undefined) || null;
    if (linkError || !actionLink) {
      throw new Error(
        linkError?.message || "Could not create your sign-in session. Please try again.",
      );
    }

    // Redeem the one-time link HERE, server-side, and hand the browser plain
    // session tokens: following the link returns a redirect carrying the
    // tokens. Sending the browser to the link instead would route the user
    // through the auth provider's domain mid-sign-in; this way the whole
    // flow stays on blackwhole.online.
    const redeemed = await redeemActionLink(actionLink);
    return { ...redeemed, username: ghUser?.login ?? "" };
  });


/**
 * Follows a one-time auth action link from the server and extracts the
 * session tokens from the redirect it answers with. Shared by the OAuth
 * bridges so sign-in never sends the browser off-domain.
 */
export async function redeemActionLink(
  actionLink: string,
): Promise<{ accessToken: string; refreshToken: string }> {
  const res = await fetch(actionLink, { redirect: "manual" });
  const location = res.headers.get("location") || "";
  const hashIdx = location.indexOf("#");
  const queryIdx = location.indexOf("?");
  const fragParams = new URLSearchParams(hashIdx >= 0 ? location.slice(hashIdx + 1) : "");
  const queryParams = new URLSearchParams(
    queryIdx >= 0 ? location.slice(queryIdx + 1, hashIdx >= 0 ? hashIdx : undefined) : "",
  );
  const accessToken = fragParams.get("access_token") || queryParams.get("access_token");
  const refreshToken = fragParams.get("refresh_token") || queryParams.get("refresh_token");
  if (!accessToken || !refreshToken) {
    throw new Error("Could not create your sign-in session. Please try again.");
  }
  return { accessToken, refreshToken };
}
