// Guardian authentication — how a run keeps working with no browser attached.
//
// The platform keeps server work alive only inside an open request, so a run
// that must survive a closed tab needs a request the SERVER owns. Those
// internal requests prove themselves with a secret nobody outside the app can
// mint: AGENT_GUARDIAN_SECRET when an external guardian is configured, else a
// value derived from the service-role key the server already holds.
let derivedSecretCache: string | null | undefined;

export async function derivedGuardianSecret(): Promise<string | null> {
  if (derivedSecretCache !== undefined) return derivedSecretCache;
  const key =
    process.env.AGENT_GUARDIAN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "";
  if (!key) {
    derivedSecretCache = null;
    return null;
  }
  try {
    const bytes = new TextEncoder().encode("bw-guardian:" + key);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    derivedSecretCache = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    derivedSecretCache = null;
  }
  return derivedSecretCache;
}

function secretsMatch(expected: string | null, got: string | null): boolean {
  if (!expected || !got || expected.length !== got.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

/**
 * The secret a drain attaches to its own build-chat calls.
 *
 * A drain outlives the request that started it, so it cannot rely on the
 * user's bearer: that token expires mid-run and the round comes back 401.
 * The guardian path proves server identity and lets build-chat resolve the
 * run's OWNER from agent_runs, so every query stays scoped to that user.
 */
export async function drainGuardianSecret(): Promise<string | undefined> {
  return process.env.AGENT_GUARDIAN_SECRET ?? (await derivedGuardianSecret()) ?? undefined;
}

/** True when this request came from the app's own guardian/keeper path. */
export async function guardianSecretOk(request: Request): Promise<boolean> {
  const got = request.headers.get("x-guardian-secret");
  if (!got) return false;
  if (secretsMatch(process.env.AGENT_GUARDIAN_SECRET ?? null, got)) return true;
  return secretsMatch(await derivedGuardianSecret(), got);
}

/** Never derive the destination of a credential-bearing request from client headers. */
export function guardianInternalOrigin(): string {
  const configured = process.env.AGENT_INTERNAL_ORIGIN?.trim();
  const raw =
    configured ||
    (process.env.NODE_ENV === "development" ? "http://localhost:5173" : "https://blackwhole.online");
  const url = new URL(raw);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("Invalid AGENT_INTERNAL_ORIGIN configuration");
  }
  return url.origin;
}
