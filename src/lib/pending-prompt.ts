/**
 * The homepage composer is available to signed-out visitors, but a build needs an
 * account. Rather than throw the brief away, it is stashed here and picked back up
 * by the studio composer after the auth round trip.
 *
 * This key was previously written by the homepage and read by nothing at all, so
 * every visitor who typed a brief, signed in, and landed on `/dashboard` had to
 * retype it.
 */
export const PENDING_PROMPT_KEY = "warp_pending_prompt";

/** Stores a brief for pickup after sign-in. Client-only. */
export function savePendingPrompt(prompt: string): void {
  const text = prompt.trim();
  if (!text) return;
  try {
    localStorage.setItem(PENDING_PROMPT_KEY, text);
  } catch {
    // Private browsing / storage disabled — the sign-in flow still works, the
    // visitor just types the brief again.
  }
}

/**
 * Returns and clears any stashed brief. Reading is destructive on purpose: a
 * leftover prompt must never silently overwrite what the user is typing now, and
 * must never resurface on a later, unrelated visit.
 */
export function takePendingPrompt(): string | null {
  try {
    const text = localStorage.getItem(PENDING_PROMPT_KEY);
    if (!text) return null;
    localStorage.removeItem(PENDING_PROMPT_KEY);
    return text.trim() || null;
  } catch {
    return null;
  }
}
