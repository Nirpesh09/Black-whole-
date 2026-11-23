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
 * Cached pair, for callers that cannot await (the admin client is built behind a
 * synchronous Proxy). Call `warmSupabaseEndpoint()` once at startup so this is
 * populated before the first request.
 */
export function resolveSupabaseEndpointSync(): { url: string; key: string } {
  const envUrl = process.env["SUPABASE_URL"] ?? "";
  const envKey = process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["SUPABASE_ANON_KEY"] || "";
  if (cached && Date.now() - cached.at < TTL_MS) return { url: cached.url, key: cached.key };
  return { url: envUrl, key: envKey };
}

/** Fire-and-forget: fill the cache without blocking the caller. */
export function warmSupabaseEndpoint(): void {
  void resolveSupabaseEndpoint().catch(() => undefined);
}

/** The verified (url, key) pair, falling back to the project the key belongs to. */
export async function resolveSupabaseEndpoint(): Promise<{ url: string; key: string; verified: boolean }> {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["SUPABASE_ANON_KEY"] || "";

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
