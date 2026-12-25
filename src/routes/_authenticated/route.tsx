import { checkBanStatus } from "@/lib/watcher.functions";
import { BannedScreen } from "@/components/watcher/BannedScreen";
import { createFileRoute, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { BadgeUnlockWatcher } from "@/components/rewards/BadgeUnlockWatcher";
import { supabase, supabaseConfigReady } from "@/integrations/supabase/client";
import { StaffPortalGuard } from "@/components/admin/StaffPortalGuard";

// A timeout is not a signed-out result. Surface a retryable route error
// instead of bouncing between /auth and /dashboard on a slow connection.
async function withTimeout<T>(operation: PromiseLike<T>, message: string): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(operation),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error(message)), 12000);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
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
    await withTimeout(
      supabaseConfigReady,
      "Connection is taking longer than expected. Please retry.",
    );
    const { data, error } = await withTimeout(
      supabase.auth.getSession(),
      "Session restore is taking longer than expected. Please retry.",
    );
    if (error?.code === "user_banned") throw new Error("BW_ACCESS_RESTRICTED");
    if (error) throw new Error("Could not restore your session. Please retry.");
    const session = data.session;
    const user = session?.user;
    if (!session || !user) {
      throw redirect({
        to: "/auth",
        search: {
          redirect: location.pathname === "/" ? "/dashboard" : location.pathname,
        },
      });
    }

    const access = await withTimeout(
      checkBanStatus({ headers: { Authorization: `Bearer ${session.access_token}` } }),
      "Could not verify account access. Please retry.",
    );
    if (access.banned) throw new Error("BW_ACCESS_RESTRICTED");
    if (access.userId !== user.id)
      throw new Error("Could not verify account access. Please retry.");

    // New accounts answer the onboarding questions exactly once.
    if (!location.pathname.startsWith("/onboarding") && onboardingVerifiedFor !== user.id) {
      const { data: profile, error: profileError } = await withTimeout(
        supabase.from("profiles").select("onboarding_completed_at").eq("id", user.id).maybeSingle(),
        "Could not load your profile. Please retry.",
      );
      if (profileError) throw new Error("Could not check your profile. Please retry.");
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
  errorComponent: ({ error, reset }) =>
    error instanceof Error && error.message === "BW_ACCESS_RESTRICTED" ? (
      <BannedScreen reason="Your account or network is restricted." expiresAt={null} />
    ) : (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center text-foreground">
        <h1 className="text-xl font-semibold">We couldn't restore your account</h1>
        <p className="text-sm text-muted-foreground">
          Your session may still be active. Check your connection and try again.
        </p>
        <button type="button" className="rounded-md border px-4 py-2" onClick={() => reset()}>
          Try again
        </button>
        <button
          type="button"
          className="text-sm underline"
          onClick={() => window.location.reload()}
        >
          Reload page
        </button>
      </div>
    ),
  component: SignedInLayout,
});

function SignedInLayout() {
  const { user } = Route.useRouteContext();
  const onboarding = useRouterState({
    select: (state) => state.matches.at(-1)?.pathname === "/onboarding",
  });
  return (
    <>
      <StaffPortalGuard />
      <BadgeUnlockWatcher key={user.id} userId={user.id} enabled={!onboarding} />
      <Outlet />
    </>
  );
}
