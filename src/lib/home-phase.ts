/**
 * Homepage day/night cycle, driven by UTC.
 *
 * The homepage's whole mood follows the UTC clock: daylight hours get a bright,
 * sunlit palette; night hours turn the page into deep space with shooting stars
 * rolling across it. The window is deliberately simple and absolute (not tied to
 * the visitor's timezone) so every visitor on earth sees the same phase at the
 * same moment — and so the server-rendered HTML and the first client render always
 * agree, which keeps hydration clean.
 */

/** Night begins at this UTC hour (inclusive). */
export const NIGHT_START_UTC = 18;
/** Night ends at this UTC hour (exclusive). */
export const NIGHT_END_UTC = 6;

export type HomePhase = "day" | "night";

/** Manual override chosen from the nav toggle; null means "follow the clock". */
export type PhaseChoice = HomePhase | "auto";

/** Pure function of the clock — safe to call during SSR and during render. */
export function getUtcPhase(now: Date = new Date()): HomePhase {
  const hour = now.getUTCHours();
  return hour >= NIGHT_START_UTC || hour < NIGHT_END_UTC ? "night" : "day";
}

/** Milliseconds until the next day↔night boundary, for the countdown label. */
export function msUntilNextFlip(now: Date = new Date()): number {
  const next = new Date(now);
  next.setUTCMinutes(0, 0, 0);
  const hour = next.getUTCHours();
  if (hour < NIGHT_END_UTC) next.setUTCHours(NIGHT_END_UTC);
  else if (hour < NIGHT_START_UTC) next.setUTCHours(NIGHT_START_UTC);
  else next.setUTCHours(NIGHT_END_UTC + 24);
  return next.getTime() - now.getTime();
}

/** "18:00 UTC" style label for the next boundary. */
export function nextFlipLabel(now: Date = new Date()): string {
  const phase = getUtcPhase(now);
  const hour = phase === "day" ? NIGHT_START_UTC : NIGHT_END_UTC;
  return `${String(hour).padStart(2, "0")}:00 UTC`;
}

/** Resolves the phase a visitor should see, honouring a manual choice. */
export function resolvePhase(choice: PhaseChoice, now: Date = new Date()): HomePhase {
  return choice === "auto" ? getUtcPhase(now) : choice;
}

const CHOICE_KEY = "warp:home-phase";

/**
 * Read the stored choice. Only ever called from an effect: touching localStorage
 * during render would make the server and client disagree and break hydration.
 */
export function readPhaseChoice(): PhaseChoice {
  try {
    const raw = localStorage.getItem(CHOICE_KEY);
    return raw === "day" || raw === "night" ? raw : "auto";
  } catch {
    return "auto";
  }
}

export function writePhaseChoice(choice: PhaseChoice): void {
  try {
    if (choice === "auto") localStorage.removeItem(CHOICE_KEY);
    else localStorage.setItem(CHOICE_KEY, choice);
  } catch {
    // Private browsing — the toggle still works for this visit.
  }
}
