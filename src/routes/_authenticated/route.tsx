import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { StaffPortalGuard } from "@/components/admin/StaffPortalGuard";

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
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user) {
      throw redirect({
        to: "/auth",
        search: { redirect: location.pathname === "/" ? "/dashboard" : location.pathname },
      });
    }

    // New accounts answer the onboarding questions exactly once.
    if (!location.pathname.startsWith("/onboarding") && onboardingVerifiedFor !== user.id) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("onboarding_completed_at")
        .eq("id", user.id)
        .maybeSingle();
      if (profile && !profile.onboarding_completed_at) {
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
      <Outlet />
    </>
  ),
});
