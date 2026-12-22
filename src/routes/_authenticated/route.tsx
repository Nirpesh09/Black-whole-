import { createFileRoute, Outlet, redirect, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { BadgeUnlockWatcher } from "@/components/rewards/BadgeUnlockWatcher";
import { StaffPortalGuard } from "@/components/admin/StaffPortalGuard";
import { useAuth } from "@/hooks/use-auth";
import { safeAppPath } from "@/lib/app-subdomain";
import { pendingTotp } from "@/lib/auth-session";
import { browserSnapshot, getBrowserSession } from "@/lib/browser-session";
import { onboardingComplete } from "@/lib/onboarding";

class AccountCheckError extends Error {}

function checkFailed(): never {
  throw new AccountCheckError("Could not check your account.");
}

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location, context }) => {
    const session = await getBrowserSession().catch(checkFailed);
    const setup = location.pathname.replace(/\/$/, "") === "/onboarding";
    const destination = safeAppPath(
      setup ? new URLSearchParams(location.searchStr).get("redirect") : location.href,
    );
    if (!session || pendingTotp(session)) {
      throw redirect({ to: "/auth", search: { redirect: destination }, replace: true });
    }

    const complete = await onboardingComplete(context.queryClient, session.user.id).catch(
      checkFailed,
    );
    if (browserSnapshot().session?.user.id !== session.user.id) {
      throw redirect({ to: "/auth", search: { redirect: destination }, replace: true });
    }
    if (!complete && !setup) {
      throw redirect({ to: "/onboarding", search: { redirect: destination }, replace: true });
    }
    if (complete && setup) {
      throw redirect({ href: destination, replace: true });
    }
    return { user: session.user };
  },
  errorComponent: ({ error }) => {
    if (!(error instanceof AccountCheckError)) throw error;
    return <AccountRetry />;
  },
  component: AuthenticatedLayout,
});

function AccountRetry() {
  return (
    <main className="grid min-h-dvh place-content-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold">We couldn’t load your account</h1>
      <p>Check your connection and try again.</p>
      <button type="button" className="underline" onClick={() => window.location.reload()}>
        Try again
      </button>
    </main>
  );
}

function AuthenticatedLayout() {
  const router = useRouter();
  const { user } = Route.useRouteContext();
  const auth = useAuth();
  const changed = !auth.loading && !auth.unavailable && auth.user?.id !== user.id;
  useEffect(() => {
    if (changed) void router.invalidate();
  }, [changed, router]);
  if (auth.unavailable) return <AccountRetry />;
  if (changed || auth.loading) return null;
  return (
    <>
      <StaffPortalGuard />
      <BadgeUnlockWatcher enabled />
      <Outlet />
    </>
  );
}
