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
