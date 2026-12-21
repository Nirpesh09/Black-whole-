// Server-only: the Supabase project this deployment can actually authenticate
// against.
//
// Own-project rule: when BW_SUPABASE_URL is set (Nirpesh's own Supabase
// project, entered as Lovable Project Secrets under BW_ names Lovable does
// not manage), that project is used exactly — the BW_ pair outranks every
// Lovable-injected SUPABASE_* / VITE_SUPABASE_* value, and the known-project
// fallback below never runs. Lovable pausing its managed Cloud database
// (2026-12-11, workspace credits) must not be able to switch this app back
// to the managed project. When BW_SUPABASE_URL is unset, resolution is
// exactly the legacy Lovable-env behavior described below.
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
function legacyEnvPair(): { url: string; key: string } {
  const url = process.env["SUPABASE_URL"] || import.meta.env.VITE_SUPABASE_URL || "";
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ||
    process.env["SUPABASE_ANON_KEY"] ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    "";
  return { url, key };
}

/**
 * The own-project pair, or null when BW_SUPABASE_URL is unset. The key comes
 * only from the BW_ names: pairing the own URL with a Lovable-injected key
 * would authenticate against the wrong project, so a missing BW_ key stays
 * missing and surfaces as not-configured instead of silently mixing halves.
 */
function ownPair(): { url: string; key: string } | null {
  const strict = process.env["BW_SUPABASE_ONLY"] === "1";
  const url = process.env["BW_SUPABASE_URL"]?.trim().replace(/\/$/, "");
  if (strict && url !== "https://jmzinowvcsffqcqycsuw.supabase.co") {
    // A configured cutover deliberately cannot use legacy credentials or hosts.
    return { url: "", key: "" };
  }
  if (!url) return null;
  return {
    url,
    key: process.env["BW_SUPABASE_PUBLISHABLE_KEY"] || process.env["BW_SUPABASE_ANON_KEY"] || "",
  };
}

/**
 * The configured pair every server path must resolve through: the BW_ own
 * project when BW_SUPABASE_URL is set, otherwise the legacy Lovable env.
 * Direct process.env.SUPABASE_* reads bypass the own-project rule — do not
 * add new ones.
 */
export function configuredSupabasePair(): {
  url: string;
  key: string;
  own: boolean;
} {
  const own = ownPair();
  if (own) return { ...own, own: true };
  return { ...legacyEnvPair(), own: false };
}

function envPair(): { url: string; key: string } {
  const { url, key } = configuredSupabasePair();
  return { url, key };
}

/**
 * Cached pair, for callers that cannot await (the admin client is built behind a
 * synchronous Proxy). Call `warmSupabaseEndpoint()` once at startup so this is
 * populated before the first request.
 */
export function resolveSupabaseEndpointSync(): { url: string; key: string } {
  const own = ownPair();
  // Own project: never hand out a cached fallback project.
  if (own) return own;
  const { url: envUrl, key: envKey } = envPair();
  if (cached && Date.now() - cached.at < TTL_MS) return { url: cached.url, key: cached.key };
  return { url: envUrl, key: envKey };
}

/** Fire-and-forget: fill the cache without blocking the caller. */
export function warmSupabaseEndpoint(): void {
  void resolveSupabaseEndpoint().catch(() => undefined);
}

/**
 * The verified (url, key) pair. With BW_SUPABASE_URL set this is always the
 * own project — probed for the verified flag, never replaced by a known
 * Lovable-managed project. Without it, the legacy drift fallback applies:
 * the project the key belongs to wins over a misconfigured URL.
 */
export async function resolveSupabaseEndpoint(): Promise<{
  url: string;
  key: string;
  verified: boolean;
}> {
  const own = ownPair();
  if (own) {
    const { url, key } = own;
    if (!key) return { url, key, verified: false };
    if (cached && cached.url === url && cached.key === key && Date.now() - cached.at < TTL_MS) {
      return { url, key, verified: cached.verified };
    }
    const verified = await keyWorks(url, key);
    cached = { url, key, at: Date.now(), verified };
    return { url, key, verified };
  }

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
//
// With BW_SUPABASE_URL set, only BW_ service keys are candidates
// (dedicated BW_SUPABASE_SECRET_KEY, then existing service-role aliases):
// the Lovable-injected key belongs to the managed project and must never be
// paired with the own project's URL.
// ---------------------------------------------------------------------------

type ResolvedService = {
  url: string;
  key: string;
  at: number;
  verified: boolean;
  candidates: string[];
};
let cachedService: ResolvedService | null = null;

function sameServiceCandidates(cached: string[], current: string[]): boolean {
  return cached.length === current.length && cached.every((key, index) => key === current[index]);
}

async function serviceKeyWorks(url: string, key: string): Promise<boolean> {
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/profiles?select=id&limit=1`, {
      method: "HEAD",
      headers: key.startsWith("sb_secret_")
        ? { apikey: key }
        : { apikey: key, authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(6000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function serviceKeyCandidates(): string[] {
  const own = ownPair();
  if (own && !own.url) return [];
  const names = own
    ? ["BW_SUPABASE_SECRET_KEY", "BW_SUPABASE_SERVICE_ROLE_KEY", "BW_SERVICE_ROLE_KEY"]
    : ["SUPABASE_SERVICE_ROLE_KEY", "BW_SERVICE_ROLE_KEY"];
  return [
    ...new Set(
      names
        .map((n) => {
          const key = process.env[n]?.trim();
          // This separate migration slot accepts only modern server-only keys.
          if (n === "BW_SUPABASE_SECRET_KEY" && !key?.startsWith("sb_secret_")) return undefined;
          return key;
        })
        .filter((k): k is string => !!k && !k.startsWith("sb_publishable_")),
    ),
  ];
}

/**
 * The configured service-role key without probing: BW_ keys only when the
 * own project is configured, otherwise the legacy managed-first order.
 */
export function configuredServiceRoleKey(): string {
  return serviceKeyCandidates()[0] ?? "";
}

/** The service-role key that actually belongs to `url`. */
export async function resolveServiceKey(url: string): Promise<string> {
  const own = ownPair();
  if (own && own.url !== url) return "";
  const candidates = serviceKeyCandidates();
  if (candidates.length === 0) return "";
  if (
    cachedService &&
    cachedService.url === url &&
    sameServiceCandidates(cachedService.candidates, candidates) &&
    Date.now() - cachedService.at < (cachedService.verified ? TTL_MS : 30_000)
  ) {
    return cachedService.key;
  }
  for (const key of candidates) {
    if (await serviceKeyWorks(url, key)) {
      cachedService = { url, key, at: Date.now(), verified: true, candidates };
      return key;
    }
  }
  // Keep existing failure semantics, but avoid hammering the database on every
  // request where all configured keys are rejected. Never switch projects.
  cachedService = { url, key: candidates[0], at: Date.now(), verified: false, candidates };
  return candidates[0];
}

/** Cached service key for callers that cannot await (the admin Proxy). */
export function resolveServiceKeySync(url: string): string {
  if (
    cachedService &&
    cachedService.verified &&
    cachedService.url === url &&
    sameServiceCandidates(cachedService.candidates, serviceKeyCandidates()) &&
    Date.now() - cachedService.at < TTL_MS
  ) {
    return cachedService.key;
  }
  // Own project: BW_ keys only. Legacy: managed key first, BW_ alias second.
  return configuredServiceRoleKey();
}

/** Fire-and-forget warm-up so the sync accessor has a verified key. */
export function warmServiceKey(url: string): void {
  void resolveServiceKey(url).catch(() => undefined);
}
