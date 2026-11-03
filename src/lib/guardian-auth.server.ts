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

/** True when this request came from the app's own guardian/keeper path. */
export async function guardianSecretOk(request: Request): Promise<boolean> {
  const got = request.headers.get("x-guardian-secret");
  if (!got) return false;
  if (secretsMatch(process.env.AGENT_GUARDIAN_SECRET ?? null, got)) return true;
  return secretsMatch(await derivedGuardianSecret(), got);
}
