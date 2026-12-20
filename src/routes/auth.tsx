import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase, supabaseConfigReady } from "@/integrations/supabase/client";
import { GlassAuth } from "@/components/auth/GlassAuth";
import { redirectToAppSubdomain } from "@/lib/app-subdomain";
import { verifyEmailSecure } from "@/lib/security.functions";


export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>) => ({
    ...(typeof search.redirect === "string" ? { redirect: search.redirect } : {}),
    // The one-click verification link from the signup email:
    // /auth?verify=123456&email=me@example.com
    ...(typeof search.verify === "string" ? { verify: search.verify } : {}),
    ...(typeof search.email === "string" ? { email: search.email } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Sign in — Black Whole" },
      {
        name: "description",
        content:
          "Sign in or create a free Black Whole account to describe an idea and watch it become a real, published website in seconds.",
      },
      { property: "og:title", content: "Sign in — Black Whole" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content: "Describe an idea. Watch it become a real, published website.",
      },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/auth" }],
  }),
  component: AuthPage,
});


/** Sanitize redirect to a same-origin path only. */
function safeRedirect(raw?: string): string {
  if (!raw || raw === "/") return "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}


function AuthPage() {
  const navigate = useNavigate();
  const { redirect: redirectParam, verify, email } = Route.useSearch();
  const target = safeRedirect(redirectParam);
  const runVerifyEmail = useServerFn(verifyEmailSecure);
  const linkVerification = useRef<{ key: string; result: ReturnType<typeof runVerifyEmail> } | null>(null);

  // NOTE (2026-10-29, updated 2026-11-13): the marketing→app-subdomain
  // bounce was removed once because app.blackwhole.online 302-redirected
  // everything back to blackwhole.online, which looped sign-in. The hop is
  // back now, but only as a guarded post-auth landing (see
  // redirectToAppSubdomain): it fires only on the main host and stands
  // down for a couple of minutes if the subdomain just bounced us back,
  // so sign-in keeps working on this host until the subdomain is live.


  // Verify a link only once, even if React re-runs the effect. Strip the
  // code from the route immediately, but keep the pending result alive so the
  // toast is not lost when the search parameters change.
  useEffect(() => {
    if (verify && email) {
      const key = email + ":" + verify;
      if (linkVerification.current?.key !== key) {
        linkVerification.current = {
          key,
          result: runVerifyEmail({ data: { email, code: verify } }).catch(() => ({
            ok: false,
            error: "Verification failed. Open the link from your email again.",
          })),
        };
      }
      navigate({ to: "/auth", search: { redirect: redirectParam || undefined }, replace: true });
      return;
    }
    const pending = linkVerification.current;
    if (!pending) return;
    let active = true;
    pending.result.then((result) => {
      if (!active) return;
      linkVerification.current = null;
      if (result.ok) {
        toast.success("Email verified! Sign in with your email and password to continue.");
      } else {
        toast.error(result.error || "That verification link didn't work. Request a new one by signing in again.");
      }
    }).catch(() => {
      if (!active) return;
      linkVerification.current = null;
      toast.error("Verification failed. Open the link from your email again.");
    });
    return () => { active = false; };
  }, [verify, email, navigate, redirectParam, runVerifyEmail]);

  // Someone who already has a session should never sit on the sign-in screen.
  // Covers both an existing session and one that lands mid-page (OAuth
  // return, email confirmation): the one-shot getSession check raced the
  // client's URL-token parsing, so OAuth returns could sit here forever.
  useEffect(() => {
    let active = true;
    let navigating = false;
    const go = () => {
      if (!active || navigating) return;
      navigating = true;
      let stored: string | null = null;
      try {
        stored = sessionStorage.getItem("warp_auth_redirect");
        sessionStorage.removeItem("warp_auth_redirect");
      } catch { /* storage can be disabled */ }
      const dest = safeRedirect(stored ?? target);
      // Post-auth landing: hop to the app subdomain when we are on the
      // main host. redirectToAppSubdomain() returns false (no hop) when
      // the subdomain is not ready yet, and we navigate in-app as before
      // so login never breaks.
      if (!redirectToAppSubdomain(dest)) {
        navigate({ to: dest, replace: true });
      }
    };
    // Only restore an existing session here. GlassAuth owns active sign-in
    // and waits for its second-factor step before navigating. A live
    // SIGNED_IN event during setSession must not race that process.
    let unsubscribe: (() => void) | undefined;
    void supabaseConfigReady.then(() => {
      if (!active) return;
      const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
        if (active && event === "INITIAL_SESSION" && session?.user) {
          // Avoid starting another Supabase operation inside its auth callback.
          setTimeout(() => {
            if (active) go();
          }, 0);
        }
      });
      unsubscribe = () => sub.subscription.unsubscribe();
    }).catch(() => {
      if (active) toast.error("Could not restore your session. You can sign in again.");
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [navigate, target]);


  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex-1">
        <GlassAuth redirectTo={target} />
      </div>
      <p className="px-6 pb-6 text-center text-xs text-muted-foreground">
        By continuing you agree to our{" "}
        <a href="/terms" className="underline underline-offset-2 hover:text-foreground">Terms of Service</a>{" "}
        and{" "}
        <a href="/privacy" className="underline underline-offset-2 hover:text-foreground">Privacy Policy</a>, which
        explain what we store and how to delete your account.
      </p>
    </div>
  );
}


export { redirect };
