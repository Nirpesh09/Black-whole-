// Diagnostic flag (?diag=1): opt-in only, shows the raw failure detail of a
// failed run in the timeline. The flag lives in the URL query string, so it
// must be carried through every navigation that rebuilds the search — the
// dashboard used to navigate to a fresh workspace URL with only
// { fresh: true }, dropping ?diag=1, so diagnostics were never active for
// the run (2026-12-05 Max live test). Pure helpers so the carry logic is
// unit-testable; the route's validateSearch must also pass `diag` through,
// or TanStack Router strips it on navigation.

/**
 * True when the given query string (e.g. window.location.search) asks for
 * diagnostics. Accepts both spellings: "?diag=1" (typed by hand) and
 * "?diag=true" (what TanStack Router writes when the dashboard carries the
 * flag as the boolean `true` from diagSearchValue). The old exact "1"
 * check silently rejected the carried "true" form, so diagnostics were
 * never active in the workspace even with the flag in the URL the whole
 * run (2026-12-05 Max live test: diag=true present, no detail anywhere).
 */
export function hasDiagFlag(search: string): boolean {
  try {
    const value = new URLSearchParams(search).get("diag")?.trim().toLowerCase();
    return value === "1" || value === "true";
  } catch {
    return false;
  }
}

/**
 * The `diag` search value to carry into the next navigation, or undefined
 * when diagnostics are off (so the key stays out of the URL entirely).
 */
export function diagSearchValue(search: string): true | undefined {
  return hasDiagFlag(search) ? true : undefined;
}

/**
 * The `diag` value a route's validateSearch should return for a raw
 * search value: `true` when it asks for diagnostics, otherwise
 * `undefined` — never `false`. A route that returns `false` makes
 * TanStack Router write `diag=false` into the URL when it syncs the
 * validated search, and from then on every read sees the flag as
 * explicitly off — the 2026-12-06 Max live test opened with ?diag=1,
 * the home page redirect dropped it, and the workspace URL came back
 * `?fresh=true&diag=false`, so no raw error detail was ever recorded.
 * Returning `undefined` keeps the key out of the URL entirely when
 * diagnostics are off, which is also what diagSearchValue promises.
 */
export function diagValidatedValue(value: unknown): true | undefined {
  if (value === true) return true;
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (v === "1" || v === "true") return true;
  }
  return undefined;
}

// ─── Session-backed flag ────────────────────────────────────────────────────
// The URL query string is the only carrier the flag had, and it proved
// fragile: the 2026-12-07 Max live test opened https://blackwhole.online/?diag=1
// and the workspace URL still came back `?fresh=true` with no diag param at
// all — even though every link in the chain is code-correct (the home page
// navigate carries it, the dashboard startBuild carries it, the workspace
// validateSearch passes it through, and TanStack Router does not strip
// unknown params — verified against the router 1.170.41 source and a
// buildLocation probe, which yields `/dashboard?diag=true`). So the query
// string alone can be lost before the app's own code ever reads it, and
// there is no second carrier to fall back on. Back the flag with
// sessionStorage as well: the moment any page loads with ?diag=1 it is
// remembered for the tab, and every carry point reads the URL first and the
// session second. sessionStorage (not localStorage) so the flag lives only
// for the tab that asked for it and never leaks into a later session. The
// pure URL helpers above are unchanged — these are the session-aware
// versions the navigation and run-body call sites use.

/** sessionStorage key for the remembered diagnostics flag. */
export const DIAG_SESSION_KEY = "bh.diag";

/**
 * Remember that this tab asked for diagnostics. Call it on mount from the
 * app shell so the flag is captured the moment any page loads with it —
 * before auth resolves and before any redirect runs — instead of only
 * when the home page's signed-in effect gets around to reading the URL.
 * Never throws (private mode / no storage): the URL carry still works.
 */
export function rememberDiagFlag(search: string): void {
  if (!hasDiagFlag(search)) return;
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(DIAG_SESSION_KEY, "1");
    }
  } catch {
    /* storage unavailable — the URL carry is the fallback */
  }
}

/**
 * True when diagnostics are on for this tab: the given query string asks
 * for them, or an earlier page in this tab already did. This is what the
 * run body and the navigation carries read — not hasDiagFlag alone — so a
 * run still records raw failure detail even when the workspace URL lost
 * the flag on the way in.
 */
export function readDiagFlag(search: string): boolean {
  if (hasDiagFlag(search)) return true;
  try {
    if (typeof sessionStorage !== "undefined") {
      return sessionStorage.getItem(DIAG_SESSION_KEY) === "1";
    }
  } catch {
    /* storage unavailable */
  }
  return false;
}

/**
 * The `diag` search value to carry into the next navigation: `true` when
 * diagnostics are on for this tab (URL or remembered session), otherwise
 * `undefined` so the key stays out of the URL entirely. Replaces
 * diagSearchValue at the navigation call sites.
 */
export function diagCarryValue(search: string): true | undefined {
  return readDiagFlag(search) ? true : undefined;
}
