// Server-only: the Supabase project this deployment can actually authenticate
// against.
//
// The env pair can drift: the URL and the publishable key are injected from
// different places, so a key that belongs to project A can end up served with
// project B's URL. Supabase then answers every auth call with 401 "Invalid API
// key" while the rest of the site keeps rendering — sign-in and sign-up die
// silently.
//
// So the pair is verified before it is handed out, and the known project URLs
// are tried when the configured one rejects the key. Results are cached, so
// this costs one probe per few minutes, not one per request.

const KNOWN_PROJECT_URLS = [
  "https://eaeluuiwakbgtcdlytia.supabase.co",
  "https://jmzinowvcsffqcqycsuw.supabase.co",
];

const TTL_MS = 5 * 60_000;

type Resolved = { url: string; key: string; at: number; verified: boolean };
let cached: Resolved | null = null;

async function keyWorks(url: string, key: string): Promise<boolean> {
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/auth/v1/settings`, {
      headers: { apikey: key },
      signal: AbortSignal.timeout(6000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Server-side reads of the Supabase pair.
 *
 * The browser client is configured from `VITE_SUPABASE_*`, which Vite bakes into
 * the bundle at build time. This module used to read only `process.env`, so on a
 * deployment where the runtime env is absent but the build-time values are
 * present it resolved to nothing: /api/health answered `supabase:
 * not_configured` on a site whose auth and database were working fine. Read the
 * same three sources the client does, in the same order.
 */
function envPair(): { url: string; key: string } {
  const url =
    process.env["SUPABASE_URL"] ||
    import.meta.env.VITE_SUPABASE_URL ||
    "";
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ||
    process.env["SUPABASE_ANON_KEY"] ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    "";
  return { url, key };
}

/**
 * Cached pair, for callers that cannot await (the admin client is built behind a
 * synchronous Proxy). Call `warmSupabaseEndpoint()` once at startup so this is
 * populated before the first request.
 */
export function resolveSupabaseEndpointSync(): { url: string; key: string } {
  const { url: envUrl, key: envKey } = envPair();
  if (cached && Date.now() - cached.at < TTL_MS) return { url: cached.url, key: cached.key };
  return { url: envUrl, key: envKey };
}

/** Fire-and-forget: fill the cache without blocking the caller. */
export function warmSupabaseEndpoint(): void {
  void resolveSupabaseEndpoint().catch(() => undefined);
}

/** The verified (url, key) pair, falling back to the project the key belongs to. */
export async function resolveSupabaseEndpoint(): Promise<{ url: string; key: string; verified: boolean }> {
  const { url, key } = envPair();

  if (!url || !key) return { url, key, verified: false };

  if (cached && cached.url === url && cached.key === key && Date.now() - cached.at < TTL_MS) {
    return { url: cached.url, key: cached.key, verified: cached.verified };
  }

  if (await keyWorks(url, key)) {
    cached = { url, key, at: Date.now(), verified: true };
    return { url, key, verified: true };
  }

  for (const candidate of KNOWN_PROJECT_URLS) {
    if (candidate === url) continue;
    if (await keyWorks(candidate, key)) {
      console.warn(
        `[Supabase] configured URL ${url} rejects the publishable key; using ${candidate} instead.`,
      );
      cached = { url: candidate, key, at: Date.now(), verified: true };
      return { url: candidate, key, verified: true };
    }
  }

  // Nothing validated: keep the configured pair and let the caller report it.
  cached = { url, key, at: Date.now(), verified: false };
  return { url, key, verified: false };
}


// ---------------------------------------------------------------------------
// Service-role half.
//
// The same drift hits the secret key: Lovable injects its own
// SUPABASE_SERVICE_ROLE_KEY while the verified BW_ secret is the one that
// belongs to this project. Whichever key does not match the resolved URL makes
// every admin call answer "Invalid API key" — that is what the GitHub bridge
// hit when it tried to create a user.
// ---------------------------------------------------------------------------

type ResolvedService = { url: string; key: string; at: number };
let cachedService: ResolvedService | null = null;

async function serviceKeyWorks(url: string, key: string): Promise<boolean> {
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/profiles?select=id&limit=1`, {
      headers: { apikey: key, authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(6000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** The service-role key that actually belongs to `url`. */
export async function resolveServiceKey(url: string): Promise<string> {
  const candidates = [process.env["SUPABASE_SERVICE_ROLE_KEY"], process.env["BW_SERVICE_ROLE_KEY"]].filter(
    (k): k is string => !!k,
  );
  if (candidates.length === 0) return "";
  if (cachedService && cachedService.url === url && Date.now() - cachedService.at < TTL_MS) {
    return cachedService.key;
  }
  for (const key of candidates) {
    if (await serviceKeyWorks(url, key)) {
      cachedService = { url, key, at: Date.now() };
      return key;
    }
  }
  return candidates[0];
}

/** Cached service key for callers that cannot await (the admin Proxy). */
export function resolveServiceKeySync(url: string): string {
  if (cachedService && cachedService.url === url && Date.now() - cachedService.at < TTL_MS) {
    return cachedService.key;
  }
  // Managed key first: it is rebound to this project's backend; BW_ is a stale override.
  return process.env["SUPABASE_SERVICE_ROLE_KEY"] || process.env["BW_SERVICE_ROLE_KEY"] || "";
}

/** Fire-and-forget warm-up so the sync accessor has a verified key. */
export function warmServiceKey(url: string): void {
  void resolveServiceKey(url).catch(() => undefined);
}
