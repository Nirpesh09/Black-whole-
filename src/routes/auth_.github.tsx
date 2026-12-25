import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Github, XCircle } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { WarpLogo } from "@/components/WarpLogo";
import { supabase } from "@/integrations/supabase/client";
import { redirectToAppSubdomain, safeAppPath } from "@/lib/app-subdomain";
import { completeGithubOAuth } from "@/lib/github.functions";
import { completeGithubLogin, isGithubLoginState } from "@/lib/github-login.functions";

export const Route = createFileRoute("/auth_/github")({
  head: () => ({
    meta: [{ title: "Connecting GitHub — Black Whole", name: "robots", content: "noindex" }],
  }),
  validateSearch: (s: Record<string, string>) => ({
    code: typeof s.code === "string" ? s.code : "",
    state: typeof s.state === "string" ? s.state : "",
    error: typeof s.error === "string" ? s.error : "",
    error_description: typeof s.error_description === "string" ? s.error_description : "",
  }),
  component: GithubCallbackPage,
});

function GithubCallbackPage() {
  const { code, state, error, error_description } = Route.useSearch();
  const navigate = useNavigate();
  const complete = useServerFn(completeGithubOAuth);
  const completeLogin = useServerFn(completeGithubLogin);
  const [status, setStatus] = useState<"working" | "done" | "failed">("working");
  const [message, setMessage] = useState<string | null>(null);
  const ran = useRef(false);
  const isLogin = isGithubLoginState(state || "");

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    if (error) {
      setStatus("failed");
      setMessage(error_description || error);
      return;
    }
    if (!code || !state) {
      setStatus("failed");
      setMessage("GitHub did not send back the expected connect response.");
      return;
    }

    if (isLogin) {
      // GitHub sign-in: the server exchanged the code and redeemed the
      // session link itself, so all that remains is storing the session
      // here. The provider handshake stays on blackwhole.online; the
      // final landing hops to the app subdomain (guarded: if the
      // subdomain is not ready yet we stay here).
      setStatus("working");
      completeLogin({ data: { code, state } })
        .then(async (res) => {
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: res.accessToken,
            refresh_token: res.refreshToken,
          });
          if (sessionError) throw sessionError;
          setStatus("done");
          setMessage(`Signed in as ${res.username}`);
          toast.success(`Signed in as ${res.username}`);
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
          setMessage(e instanceof Error ? e.message : "GitHub sign-in failed.");
        });
      return;
    }

    complete({ data: { code, state } })
      .then((res) => {
        setStatus("done");
        setMessage(`Connected as ${res.username}`);
        toast.success(`GitHub connected as ${res.username}`);
        let returnToImport = false;
        try {
          returnToImport = sessionStorage.getItem("bw-github-return-import") === "1";
          sessionStorage.removeItem("bw-github-return-import");
        } catch {
          /* storage unavailable; dashboard remains the fallback */
        }
        window.setTimeout(
          () =>
            navigate({
              to: "/dashboard",
              search: returnToImport ? { github: "import" } : {},
              replace: true,
            }),
          1200,
        );
      })
      .catch((e) => {
        setStatus("failed");
        setMessage(e instanceof Error ? e.message : "Could not connect GitHub.");
      });
  }, [code, state, error, error_description, complete, completeLogin, isLogin, navigate]);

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
              <h1 className="text-lg font-semibold">
                {isLogin ? "Signing you in…" : "Connecting GitHub…"}
              </h1>
              <p className="text-sm text-muted-foreground">
                Finishing the handshake. This only takes a second.
              </p>
            </>
          )}
          {status === "done" && (
            <>
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
              <h1 className="text-lg font-semibold">
                {isLogin ? "GitHub signed in" : "GitHub connected"}
              </h1>
              <p className="text-sm text-muted-foreground">{message}</p>
              <p className="text-xs text-muted-foreground">
                {isLogin ? "Opening your studio…" : "Taking you to your studio…"}
              </p>
            </>
          )}
          {status === "failed" && (
            <>
              <XCircle className="mx-auto h-8 w-8 text-red-400" />
              <h1 className="text-lg font-semibold">
                {isLogin ? "GitHub sign-in failed" : "Could not connect GitHub"}
              </h1>
              <p className="break-words text-sm text-muted-foreground">{message}</p>
              <button
                onClick={() => navigate({ to: isLogin ? "/auth" : "/dashboard", replace: true })}
                className="mx-auto flex items-center gap-2 rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90"
              >
                <Github className="h-4 w-4" /> {isLogin ? "Back to sign in" : "Back to the studio"}
              </button>
            </>
          )}
        </motion.div>
      </div>
    </main>
  );
}
