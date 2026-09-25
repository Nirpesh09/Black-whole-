import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { StaffPortalGuard } from "@/components/admin/StaffPortalGuard";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw redirect({
        to: "/auth",
        search: { redirect: location.pathname === "/" ? "/dashboard" : location.pathname },
      });
    }

    // New accounts answer the onboarding questions exactly once.
    if (!location.pathname.startsWith("/onboarding")) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("onboarding_completed_at")
        .eq("id", data.user.id)
        .maybeSingle();
      if (profile && !profile.onboarding_completed_at) {
        throw redirect({ to: "/onboarding" });
      }
    }

    return { user: data.user };
  },
  component: () => (
    <>
      <StaffPortalGuard />
      <Outlet />
    </>
  ),
});
