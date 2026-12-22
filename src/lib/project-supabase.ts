/** Probe the user's own database with its public key. Never attach the Black Whole session. */
export function probeProjectSupabase(url: string, publicKey: string) {
  const headers = new Headers({ apikey: publicKey });
  if (!publicKey.startsWith("sb_publishable_")) {
    headers.set("Authorization", `Bearer ${publicKey}`);
  }
  return fetch(`${url}/rest/v1/`, {
    headers,
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
}
