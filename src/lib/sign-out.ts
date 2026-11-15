import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Single clean sign-out path used everywhere in the app.
 *
 * Order matters: in-flight queries are cancelled before the session is cleared
 * so they cannot 401 in a storm, the cache is emptied so the back button cannot
 * rehydrate a shell from private data, and any local scratch state we own is
 * dropped. Navigation uses REPLACE so protected routes leave the history stack.
 */
export async function cleanSignOut(
  queryClient: QueryClient,
  navigate: (opts: { to: string; replace?: boolean }) => void,
  to = "/",
) {
  try {
    await queryClient.cancelQueries();
  } catch {
    /* cancellation is best-effort */
  }
  queryClient.clear();

  try {
    // Global scope (audit 2.5): the old "local" scope left a stolen
    // refresh token usable after an ordinary logout until expiry —
    // logging out did not end a hijacked session. Global revokes every
    // refresh token for the account; "sign out everywhere" in Settings
    // is now the same action, kept as the explicit button.
    await supabase.auth.signOut({ scope: "global" });
  } catch {
    /* the session is being discarded regardless */
  }

  try {
    sessionStorage.removeItem("warp_auth_redirect");
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("warp_") || key.startsWith("cosmic_")) localStorage.removeItem(key);
    }
  } catch {
    /* storage may be unavailable in embedded contexts */
  }

  navigate({ to, replace: true });
}
