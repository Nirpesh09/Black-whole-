import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { BadgeUnlockWatcher } from "@/components/rewards/BadgeUnlockWatcher";
import { supabase } from "@/integrations/supabase/client";
import { StaffPortalGuard } from "@/components/admin/StaffPortalGuard";
import { readStoredSession } from "@/lib/auth-session";

// getSession() can make a token-refresh network call. On a bad connection
// that call can hang indefinitely with no built-in timeout, which would hang
// this whole route transition (and the router's pending UI) with it. Race it
// against a timeout and fail closed — same posture as a confirmed logged-out
// session — so navigation always resolves instead of hanging.
const SESSION_CHECK_TIMEOUT_MS = 6000;

async function getSessionWithTimeout() {
  return Promise.race([
    supabase.auth.getSession(),
    new Promise<{ data: { session: null } }>((resolve) =>
      setTimeout(() => resolve({ data: { session: null } }), SESSION_CHECK_TIMEOUT_MS),
    ),
  ]);
}

/**
 * Onboarding is asked once per signed-in user, not once per navigation. The
 * check below still runs the first time we see a user (and any time we could
 * not confirm completion), so new accounts are never skipped.
 */
let onboardingVerifiedFor: string | null = null;

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    // getSession restores the persisted session from local storage instantly.
    // getUser() would add a network round-trip to every navigation and made the
    // dashboard visibly slow to arrive after sign-in.
    let { data } = await getSessionWithTimeout();
    let user = data.session?.user;
    if (!user) {
      // A fresh deploy can make the first token refresh slow. Retry once
      // before treating the visitor as signed out — never bounce a signed-in
      // user to the login screen just because one restore was slow.
      await new Promise((r) => setTimeout(r, 750));
      ({ data } = await getSessionWithTimeout());
      user = data.session?.user;
    }
    if (!user) {
      // getSession() can still return null transiently while a token refresh
      // is in flight — or failed once — on a slow connection, even though
      // the sign-in is real and sits in storage. The old code failed closed
      // here and redirected to /auth, while the /auth page bounces a
      // signed-in user straight back to /dashboard: the login page
      // "fluctuated" forever, and only a hard refresh (which re-read the
      // session from storage) fixed it. A non-expired token in storage
      // proves the sign-in with no network at all, so let the navigation
      // through — the client hydrates the session a moment later, and the
      // server functions independently require a valid token anyway.
      const stored = readStoredSession();
      if (stored?.user) {
        return { user: stored.user as NonNullable<typeof user> };
      }
      throw redirect({
        to: "/auth",
        search: {
          redirect: location.pathname === "/" ? "/dashboard" : location.pathname,
        },
      });
    }

    // New accounts answer the onboarding questions exactly once.
    if (!location.pathname.startsWith("/onboarding") && onboardingVerifiedFor !== user.id) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("onboarding_completed_at")
        .eq("id", user.id)
        .maybeSingle();
      // A missing profile row must not sail through to the dashboard:
      // without a row there is nothing to mark complete, so the gate
      // sends the user to onboarding instead of failing open.
      if (!profile || !profile.onboarding_completed_at) {
        throw redirect({ to: "/onboarding" });
      }
      if (profile?.onboarding_completed_at) {
        onboardingVerifiedFor = user.id;
      }
    }

    return { user };
  },
  component: () => (
    <>
      <StaffPortalGuard />
      {/* Awards real badges (owner, verified, streaks) once per session.
          This route only ever renders signed in, so `enabled` is always
          true here. Without this mount syncBadges never runs and no badge
          is ever awarded — profiles show "No badges earned yet" forever. */}
      <BadgeUnlockWatcher enabled />
      <Outlet />
    </>
  ),
});
