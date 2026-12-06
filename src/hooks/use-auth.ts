import { useEffect, useRef, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// getSession() can trigger a token-refresh network call. On a slow or flaky
// connection that call can hang well past any reasonable wait, and with no
// timeout the splash screen that gates on `loading` would then hang forever
// too — a dead end with no retry and no way out. Past this many ms we stop
// waiting and treat the session as unknown/logged-out (fails closed, same as
// the catch block below), so the page always resolves to something usable.
const SESSION_RESTORE_TIMEOUT_MS = 6000;

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  // Guard against state updates after unmount (React 19 strict warning)
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;

    let unsubscribe: (() => void) | undefined;
    const timeout = setTimeout(() => {
      if (!mounted.current) return;
      setLoading(false);
    }, SESSION_RESTORE_TIMEOUT_MS);

    try {
      const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
        if (!mounted.current) return;
        clearTimeout(timeout);
        setSession(s);
        setUser(s?.user ?? null);
        setLoading(false);
      });
      unsubscribe = () => sub.subscription.unsubscribe();

      void supabase.auth
        .getSession()
        .then(({ data }) => {
          if (!mounted.current) return;
          setSession(data.session);
          setUser(data.session?.user ?? null);
        })
        // A slow first restore (e.g. right after a deploy) must not read as
        // "logged out": a second pass settles any pending token refresh.
        // The second pass used to discard its result — the session it
        // settled never reached state, so a slow restore stayed logged-out
        // until the auth-state listener happened to fire.
        .then(() => supabase.auth.getSession())
        .then(({ data }) => {
          if (!mounted.current) return;
          if (data.session) {
            setSession(data.session);
            setUser(data.session.user);
          }
        })
        .catch((error: unknown) => {
          console.error("Unable to restore the authentication session:", error);
        })
        .finally(() => {
          clearTimeout(timeout);
          if (mounted.current) setLoading(false);
        });
    } catch (error) {
      // Authentication must fail closed without taking down public pages. This
      // also keeps the site usable if a deployment briefly misses its runtime
      // bindings while they are being refreshed.
      console.error("Unable to initialize authentication:", error);
      clearTimeout(timeout);
      setSession(null);
      setUser(null);
      setLoading(false);
    }

    return () => {
      mounted.current = false;
      clearTimeout(timeout);
      unsubscribe?.();
    };
  }, []);

  return { session, user, loading };
}
