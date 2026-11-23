import { supabase, supabaseConfigReady } from "@/integrations/supabase/client";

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
 */
let lastToken = "";

export function rememberToken(token: string | null | undefined) {
  if (token) lastToken = token;
}

export async function currentToken(): Promise<string> {
  try {
    // Never touch the client before the runtime pair is adopted: doing so used
    // to construct it with no key and throw "supabaseKey is required".
    await supabaseConfigReady;
    const { data } = await supabase.auth.getSession();
    const live = data.session?.access_token;
    if (live) lastToken = live;
  } catch {
    /* offline: fall back to the last known token */
  }
  return lastToken;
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
      lastToken = fresh;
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
