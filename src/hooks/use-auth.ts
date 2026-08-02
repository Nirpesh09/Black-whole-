import { useEffect, useRef, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  // Guard against state updates after unmount (React 19 strict warning)
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;

    let unsubscribe: (() => void) | undefined;

    try {
      const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
        if (!mounted.current) return;
        setSession(s);
        setUser(s?.user ?? null);
        setLoading(false);
      });
      unsubscribe = () => sub.subscription.unsubscribe();

      void supabase.auth.getSession()
        .then(({ data }) => {
          if (!mounted.current) return;
          setSession(data.session);
          setUser(data.session?.user ?? null);
        })
        .catch((error: unknown) => {
          console.error("Unable to restore the authentication session:", error);
        })
        .finally(() => {
          if (mounted.current) setLoading(false);
        });
    } catch (error) {
      // Authentication must fail closed without taking down public pages. This
      // also keeps the site usable if a deployment briefly misses its runtime
      // bindings while they are being refreshed.
      console.error("Unable to initialize authentication:", error);
      setSession(null);
      setUser(null);
      setLoading(false);
    }

    return () => {
      mounted.current = false;
      unsubscribe?.();
    };
  }, []);

  return { session, user, loading };
}
