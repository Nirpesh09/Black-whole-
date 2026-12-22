import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Chrome, XCircle } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { WarpLogo } from "@/components/WarpLogo";
import { hasVerifiedRuntimeSupabaseConfig, supabase, supabaseConfigReady } from "@/integrations/supabase/client";
import { completeRuntimeOAuthSession } from "@/lib/google-oauth-recovery";
import { redirectToAppSubdomain, safeAppPath } from "@/lib/app-subdomain";
import { completeGoogleLogin, isGoogleLoginState } from "@/lib/google-login.functions";

export const Route = createFileRoute("/auth_/google")({
  head: () => ({
    meta: [
      { title: "Connecting Google — Black Whole", name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: (s: Record<string, string>) => ({
    code: typeof s.code === "string" ? s.code : "",
    state: typeof s.state === "string" ? s.state : "",
    error: typeof s.error === "string" ? s.error : "",
    error_description:
      typeof s.error_description === "string" ? s.error_description : "",
  }),
  component: GoogleCallbackPage,
});

function GoogleCallbackPage() {
  const { code, state, error, error_description } = Route.useSearch();
  const navigate = useNavigate();
  const completeLogin = useServerFn(completeGoogleLogin);
  const [status, setStatus] = useState<"working" | "done" | "failed">("working");
  const [message, setMessage] = useState<string | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    if (error) {
      setStatus("failed");
      setMessage(error_description || error);
      return;
    }
    if (!code || !state || !isGoogleLoginState(state)) {
      setStatus("failed");
      setMessage("Google did not send back the expected sign-in response.");
      return;
    }

    // The server exchanges the code and redeems the session link itself;
    // here we only store the session. The provider handshake stays on
    // blackwhole.online; the final landing hops to the app subdomain
    // (guarded: if the subdomain is not ready yet we stay here).
    completeLogin({ data: { code, state } })
      .then(async (res) => {
        const { error: sessionError } = await completeRuntimeOAuthSession(
          supabaseConfigReady,
          () => {
            if (!hasVerifiedRuntimeSupabaseConfig()) {
              throw new Error("Could not verify the sign-in database. Please try again.");
            }
            return supabase.auth.setSession({
              access_token: res.accessToken,
              refresh_token: res.refreshToken,
            });
          },
        );
        if (sessionError) throw sessionError;
        setStatus("done");
        setMessage(res.name ? `Signed in as ${res.name}` : "Signed in with Google");
        toast.success("Signed in with Google");
        // Re-sanitize the stored landing path: the sole writer sanitizes
        // today, but this page must not trust that — a future unsanitized
        // writer would otherwise turn this into an open redirect.
        const target = safeAppPath(sessionStorage.getItem("warp_auth_redirect"));
        sessionStorage.removeItem("warp_auth_redirect");
        window.setTimeout(() => {
          if (!redirectToAppSubdomain(target)) {
            navigate({ to: target, replace: true });
          }
        }, 400);
      })
      .catch((e) => {
        setStatus("failed");
        setMessage(e instanceof Error ? e.message : "Google sign-in failed.");
      });
  }, [code, state, error, error_description, completeLogin, navigate]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="w-full max-w-sm space-y-6 text-center">
        <WarpLogo size={44} className="mx-auto" />
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass space-y-3 rounded-2xl border border-border/60 p-6"
        >
          {status === "working" && (
            <>
              <Spinner className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
              <h1 className="text-lg font-semibold">Signing you in…</h1>
              <p className="text-sm text-muted-foreground">
                Finishing the handshake. This only takes a second.
              </p>
            </>
          )}
          {status === "done" && (
            <>
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
              <h1 className="text-lg font-semibold">Google signed in</h1>
              <p className="text-sm text-muted-foreground">{message}</p>
              <p className="text-xs text-muted-foreground">Opening your studio…</p>
            </>
          )}
          {status === "failed" && (
            <>
              <XCircle className="mx-auto h-8 w-8 text-red-400" />
              <h1 className="text-lg font-semibold">Google sign-in failed</h1>
              <p className="break-words text-sm text-muted-foreground">{message}</p>
              <button
                onClick={() => navigate({ to: "/auth", replace: true })}
                className="mx-auto flex items-center gap-2 rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90"
              >
                <Chrome className="h-4 w-4" /> Back to sign in
              </button>
            </>
          )}
        </motion.div>
      </div>
    </main>
  );
}

