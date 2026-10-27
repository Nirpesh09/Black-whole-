import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { GlassAuth } from "@/components/auth/GlassAuth";
import { verifyEmailSecure } from "@/lib/security.functions";
import { appUrl, isMarketingHost } from "@/lib/app-host";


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
      {
        property: "og:description",
        content: "Describe an idea. Watch it become a real, published website.",
      },
    ],
    links: [{ rel: "canonical", href: "https://app.blackwhole.online/auth" }],
  }),
  component: AuthPage,
});


/** Sanitize redirect to a same-origin path only. */
function safeRedirect(raw?: string): string {
  if (!raw) return "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}


function AuthPage() {
  const navigate = useNavigate();
  const { redirect: redirectParam, verify, email } = Route.useSearch();
  const target = safeRedirect(redirectParam);
  const runVerifyEmail = useServerFn(verifyEmailSecure);

  // Sign-in lives on the app subdomain: bounce main-site visitors there,
  // keeping any ?redirect= / ?verify= / ?email= params. Sessions are stored
  // per origin, so signing in must happen on the same origin as the app.
  useEffect(() => {
    if (isMarketingHost()) {
      window.location.replace(appUrl(`/auth${window.location.search}`));
    }
  }, []);


  // Someone clicked "Verify my email" in their inbox: confirm the code,
  // then let them sign in. The params are stripped right away so a page
  // refresh never re-runs the check or leaks the code into history.
  useEffect(() => {
    if (!verify || !email) return;
    let active = true;
    runVerifyEmail({ data: { email, code: verify } })
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          toast.success("Email verified! Sign in with your email and password to continue.");
        } else {
          toast.error(result.error || "That verification link didn't work. Request a new one by signing in again.");
        }
      })
      .catch(() => {
        if (active) toast.error("Verification failed. Open the link from your email again.");
      });
    navigate({ to: "/auth", search: { redirect: redirectParam || undefined }, replace: true });
    return () => {
      active = false;
    };
  }, [verify, email]);


  // Someone who already has a session should never sit on the sign-in screen.
  // Covers both an existing session and one that lands mid-page (OAuth
  // return, email confirmation): the one-shot getSession check raced the
  // client's URL-token parsing, so OAuth returns could sit here forever.
  useEffect(() => {
    let active = true;
    const go = () => {
      const stored = sessionStorage.getItem("warp_auth_redirect");
      sessionStorage.removeItem("warp_auth_redirect");
      navigate({ to: safeRedirect(stored ?? target), replace: true });
    };
    supabase.auth.getSession().then(({ data }) => {
      if (active && data.session?.user) go();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active && session?.user) go();
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [navigate, target]);


  return <GlassAuth redirectTo={target} />;
}


export { redirect };
