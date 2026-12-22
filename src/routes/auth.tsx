import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { GlassAuth } from "@/components/auth/GlassAuth";
import { safeAppPath, takeLoginDestination } from "@/lib/app-subdomain";
import { pendingTotp } from "@/lib/auth-session";
import { useAuth } from "@/hooks/use-auth";
import { verifyEmailSecure } from "@/lib/security.functions";


export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>) => ({
    ...(typeof search.redirect === "string" ? { redirect: search.redirect } : {}),
    // The one-click verification link from the signup email:
    // /auth?verify=123456&email=me@example.com
    ...((typeof search.verify === "string" || typeof search.verify === "number") &&
    /^\d{6}$/.test(String(search.verify)) ? { verify: search.verify } : {}),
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


function AuthPage() {
  const navigate = useNavigate();
  const { redirect, verify, email } = Route.useSearch();
  const { loading, session, unavailable } = useAuth();
  const factor = pendingTotp(session);
  const runVerifyEmail = useServerFn(verifyEmailSecure);
  const verification = useRef<string | null>(null);
  const leaving = useRef(false);
  const [checkingLink, setCheckingLink] = useState(false);
  const verifying = checkingLink || !!(verify && email);

  useEffect(() => {
    if (!loading) delete document.documentElement.dataset.bwRestoring;
  }, [loading]);

  // Keep one owner of navigation. setSession emits SIGNED_IN before its
  // caller resumes. Wait for verification (and MFA) before leaving /auth.
  useEffect(() => {
    if (checkingLink || loading || unavailable || leaving.current || !/^\/auth\/?$/.test(window.location.pathname)) return;
    if (verify && email) {
      const key = email + ":" + verify;
      if (verification.current === key) return;
      verification.current = key;
      // Keep the verification alive after removing its one-time URL parameters.
      setCheckingLink(true);
      void navigate({ to: "/auth", search: { redirect }, replace: true });
      void (async () => {
        try {
          const result = await runVerifyEmail({ data: { email, code: String(verify) }, signal: AbortSignal.timeout(30000) });
          if (!result.ok) {
            toast.error(result.error || "Please request a new verification code.");
          } else if (result.accessToken && result.refreshToken && !session) {
            const { error } = await supabase.auth.setSession({
              access_token: result.accessToken, refresh_token: result.refreshToken,
            });
            if (error) throw error;
          } else {
            toast.success(session ? "Email verified." : "Email verified. Sign in to continue.");
          }
        } catch {
          toast.error("Couldn’t finish verification. Try signing in again.");
        } finally {
          setCheckingLink(false);
        }
      })();
      return;
    }
    if (!session || factor) return;
    leaving.current = true;
    const href = takeLoginDestination(redirect);
    void navigate({ href, replace: true });
  }, [checkingLink, loading, unavailable, session, factor, verify, email, redirect, navigate, runVerifyEmail]);

  if (unavailable) {
    return <main className="grid min-h-dvh place-content-center gap-4">
      <p>We couldn’t check your session.</p>
      <button type="button" className="underline" onClick={() => location.reload()}>Try again</button>
    </main>;
  }
  if (loading || verifying || (session && !factor)) {
    return <main role="status" className="grid min-h-dvh place-content-center" data-bw-entry="">
      {verifying ? "Verifying your email…" : "Checking your session…"}
    </main>;
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex-1">
        <GlassAuth redirectTo={safeAppPath(redirect)} mfaFactorId={factor} />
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
