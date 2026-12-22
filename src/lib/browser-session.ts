import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseConfigReady } from "@/integrations/supabase/client";
import { clearCachedToken, getCachedToken, rememberToken } from "./auth-session";
import { rememberSessionHost } from "./session-host";

type Snapshot = {
  session: Session | null;
  loading: boolean;
  unavailable: boolean;
};
const initial: Snapshot = { session: null, loading: true, unavailable: false };
let snapshot = initial;
const subscribers = new Set<() => void>();
let listening = false;
let pending: Promise<Session | null> | undefined;
let revision = 0;

export const serverSnapshot = () => initial;
export const browserSnapshot = () => snapshot;

function publish(session: Session | null, unavailable = false) {
  revision++;
  if (session) rememberToken(session.access_token);
  else clearCachedToken();
  if (!unavailable) rememberSessionHost(!!session);
  snapshot = { session, loading: false, unavailable };
  for (const notify of subscribers) notify();
}

export function subscribeSession(notify: () => void) {
  subscribers.add(notify);
  if (snapshot.loading) void getBrowserSession().catch(() => {});
  return () => {
    subscribers.delete(notify);
  };
}

async function readSession() {
  // The runtime pair can replace the lazy client. Subscribe only after it settles.
  await supabaseConfigReady;
  if (!listening) {
    supabase.auth.onAuthStateChange((event, session) => {
      // The explicit read below also reports restore errors. The SDK's
      // INITIAL_SESSION(null) cannot distinguish those from a real logout.
      if (event !== "INITIAL_SESSION") publish(session);
    });
    listening = true;
  }
  const start = revision;
  const { data, error } = await supabase.auth.getSession();
  if (start !== revision) return snapshot.session;
  if (error) throw error;
  publish(data.session);
  return data.session;
}

/** A slow restore is retryable. It is never evidence that the user signed out. */
export function getBrowserSession(): Promise<Session | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!snapshot.loading && !snapshot.unavailable && (!snapshot.session || getCachedToken())) {
    return Promise.resolve(snapshot.session);
  }
  if (pending) return pending;
  const start = revision;
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Session restore timed out")), 9000);
  });
  pending = Promise.race([readSession(), deadline])
    .catch((error: unknown) => {
      if (revision !== start) return snapshot.session;
      publish(null, true);
      throw error;
    })
    .finally(() => {
      clearTimeout(timer);
      pending = undefined;
    });
  return pending;
}
