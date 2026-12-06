import { supabase, supabaseConfigReady } from "@/integrations/supabase/client";
import {
  getCachedToken,
  rememberToken,
} from "./auth-session";

export { rememberToken };

/**
 * Auth for the agent's API calls.
 *
 * Root cause of the "Agent chat failed / Unauthorized" loop: a chat left open
 * (or a phone tab backgrounded for an hour) kept sending the access token that
 * was current when the page mounted. Supabase access tokens expire in about an
 * hour, so every later request went out with a dead credential, the server
 * answered 401 "Unauthorized", and "Retry run" re-sent the same dead token —
 * failing forever until a reload.
 *
 * authFetch never sends a stale credential: it reads the live session right
 * before every request, and if the server still answers 401 it forces one
 * refreshSession() and retries once. Only a genuinely signed-out user ends up
 * with a 401.
 *
 * 2026-12-06: currentToken() no longer awaits getSession() on every call.
 * getSession() triggers a token-refresh network round-trip whenever the
 * token is expired (and waits for client initialisation on a cold start),
 * so the old shape serialised EVERY api call behind an auth round-trip —
 * the "every API call waits for the server" complaint — and a transiently
 * slow refresh made it return null, so calls went out with NO Authorization
 * header at all ("Unauthorized: No authorization header provided") even
 * though the user was signed in. The token is now served from the
 * in-memory cache (auth-session.ts) while it is provably fresh; getSession()
 * runs only when the cache is cold or about to expire. The cache is kept
 * in step by the auth-state listener in __root.tsx (remember on sign-in /
 * refresh, clear on sign-out), so a signed-out user never sends a cached
 * token.
 */
export async function currentToken(): Promise<string> {
  const cached = getCachedToken();
  if (cached) return cached;
  try {
    // Never touch the client before the runtime pair is adopted: doing so used
    // to construct it with no key and throw "supabaseKey is required".
    await supabaseConfigReady;
    const { data } = await supabase.auth.getSession();
    const live = data.session?.access_token;
    if (live) rememberToken(live);
    return live ?? "";
  } catch {
    // Offline (or a client that cannot initialise): fall back to the cache,
    // which only ever serves a provably fresh token.
    return getCachedToken() ?? "";
  }
}

export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const send = (token: string) => {
    const headers = new Headers(init.headers);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return fetch(input, { ...init, headers });
  };

  let res = await send(await currentToken());
  if (res.status !== 401) return res;

  // The token we had was dead. Refresh once, then retry the same request.
  try {
    const { data, error } = await supabase.auth.refreshSession();
    const fresh = data.session?.access_token;
    if (!error && fresh) {
      rememberToken(fresh);
      res = await send(fresh);
    }
  } catch {
    /* fall through and let the caller surface the 401 */
  }
  return res;
}

/** True when the server rejected the request for want of a live session. */
export function isSessionExpired(res: Response) {
  return res.status === 401;
}
