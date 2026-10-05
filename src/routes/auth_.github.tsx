import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Github, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { WarpLogo } from "@/components/WarpLogo";
import { completeGithubOAuth } from "@/lib/github.functions";

export const Route = createFileRoute("/auth_/github")({
  head: () => ({
    meta: [
      { title: "Connecting GitHub — Black Whole" },
      { name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: (s: Record<string, string>) => ({
    code: typeof s.code === "string" ? s.code : "",
    state: typeof s.state === "string" ? s.state : "",
    error: typeof s.error === "string" ? s.error : "",
    error_description:
      typeof s.error_description === "string" ? s.error_description : "",
  }),
  component: GithubCallbackPage,
});

function GithubCallbackPage() {
  const { code, state, error, error_description } = Route.useSearch();
  const navigate = useNavigate();
  const complete = useServerFn(completeGithubOAuth);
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
    if (!code || !state) {
      setStatus("failed");
      setMessage("GitHub did not send back the expected connect response.");
      return;
    }

    complete({ data: { code, state } })
      .then((res) => {
        setStatus("done");
        setMessage(`Connected as ${res.username}`);
        toast.success(`GitHub connected as ${res.username}`);
        window.setTimeout(() => navigate({ to: "/dashboard", replace: true }), 1200);
      })
      .catch((e) => {
        setStatus("failed");
        setMessage(e instanceof Error ? e.message : "Could not connect GitHub.");
      });
  }, [code, state, error, error_description, complete, navigate]);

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
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
              <h1 className="text-lg font-semibold">Connecting GitHub…</h1>
              <p className="text-sm text-muted-foreground">
                Finishing the handshake. This only takes a second.
              </p>
            </>
          )}
          {status === "done" && (
            <>
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
              <h1 className="text-lg font-semibold">GitHub connected</h1>
              <p className="text-sm text-muted-foreground">{message}</p>
              <p className="text-xs text-muted-foreground">Taking you to your studio…</p>
            </>
          )}
          {status === "failed" && (
            <>
              <XCircle className="mx-auto h-8 w-8 text-red-400" />
              <h1 className="text-lg font-semibold">Could not connect GitHub</h1>
              <p className="break-words text-sm text-muted-foreground">{message}</p>
              <button
                onClick={() => navigate({ to: "/dashboard", replace: true })}
                className="mx-auto flex items-center gap-2 rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90"
              >
                <Github className="h-4 w-4" /> Back to the studio
              </button>
            </>
          )}
        </motion.div>
      </div>
    </main>
  );
}
