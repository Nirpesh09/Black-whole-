import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseConfigReady } from "@/integrations/supabase/client";

// The runtime endpoint can replace the browser client after startup. Subscribe
// only after it settles, otherwise INITIAL_SESSION can come from the old DB.
const SESSION_RESTORE_TIMEOUT_MS = 6000;

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  // An elapsed timer cannot establish that the visitor signed out.
  const [restoreFailed, setRestoreFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    const timeout = setTimeout(() => {
      if (active) {
        setRestoreFailed(true);
        setLoading(false);
      }
    }, SESSION_RESTORE_TIMEOUT_MS);

    void supabaseConfigReady
      .then(() => {
        if (!active) return;
        // INITIAL_SESSION is emitted once the selected client's persisted state
        // is restored. Do not race it against a duplicate getSession() whose
        // stale result could overwrite a newer SIGNED_IN or SIGNED_OUT event.
        const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
          if (!active) return;
          clearTimeout(timeout);
          setRestoreFailed(false);
          setSession(next);
          setLoading(false);
        });
        unsubscribe = () => sub.subscription.unsubscribe();
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error("Unable to initialize authentication:", error);
        clearTimeout(timeout);
        setRestoreFailed(true);
        setSession(null);
        setLoading(false);
      });
    return () => {
      active = false;
      clearTimeout(timeout);
      unsubscribe?.();
    };
  }, []);

  return { session, user: session?.user ?? null, loading, restoreFailed };
}
