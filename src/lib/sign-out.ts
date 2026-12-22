import { toast } from "sonner";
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

  try {
    const { error } = await supabase.auth.signOut({ scope: "global" });
    if (error) throw error;
  } catch {
    toast.error("Couldn’t sign out. Check your connection and try again.");
    return false;
  }
  queryClient.clear();

  try {
    sessionStorage.removeItem("warp_auth_redirect");
    sessionStorage.removeItem("bw.auth.email");
    sessionStorage.removeItem("bw.auth.mode");
    sessionStorage.removeItem("bw_war_room_invite");
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("warp_") || key.startsWith("cosmic_")) localStorage.removeItem(key);
    }
  } catch {
    /* storage may be unavailable in embedded contexts */
  }

  navigate({ to, replace: true });
  return true;
}
