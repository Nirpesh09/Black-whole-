import { supabase } from "@/integrations/supabase/client";
import { getCachedToken } from "./auth-session";
import { browserSnapshot, getBrowserSession } from "./browser-session";

/** One restore for a cold page. Warm server functions and agent polls share it. */
export async function currentToken(): Promise<string> {
  if (typeof window === "undefined") return "";
  const cached = getCachedToken();
  if (cached) return cached;
  try {
    return (await getBrowserSession())?.access_token ?? "";
  } catch {
    return getCachedToken() ?? "";
  }
}

let refresh: { token: string; result: Promise<string> } | undefined;

function refreshAfter401(token: string) {
  const session = browserSnapshot().session;
  if (!session) return Promise.resolve("");
  // Another request (or the SDK) may already have rotated this token.
  if (session.access_token !== token) return currentToken();
  if (refresh?.token === token) return refresh.result;

  const result = supabase.auth
    .refreshSession()
    .then(({ data, error }) => (error ? "" : (data.session?.access_token ?? "")))
    .finally(() => {
      if (refresh?.token === token) refresh = undefined;
    });
  refresh = { token, result };
  return result;
}

/** Authenticated app endpoints only. Never replay a request under a different user. */
export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const request = input instanceof Request ? input : undefined;
  const url = new URL(request?.url ?? String(input), window.location.origin);
  if (url.origin !== window.location.origin) throw new Error("Expected a same-origin API URL.");
  const send = (token: string) => {
    const headers = new Headers(init.headers ?? request?.headers);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    else headers.delete("Authorization");
    return fetch(input, { ...init, headers });
  };

  const token = await currentToken();
  const owner = browserSnapshot().session?.user.id;
  const res = await send(token);
  if (
    res.status !== 401 ||
    !token ||
    !owner ||
    init.signal?.aborted ||
    request?.bodyUsed ||
    init.body instanceof ReadableStream ||
    browserSnapshot().session?.user.id !== owner
  )
    return res;

  const fresh = await refreshAfter401(token).catch(() => "");
  if (!fresh || init.signal?.aborted || browserSnapshot().session?.user.id !== owner) return res;
  return send(fresh);
}

export function isSessionExpired(res: Response) {
  return res.status === 401;
}
