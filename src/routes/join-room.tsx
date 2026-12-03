import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ShieldCheck, Users } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/join-room")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Join the Agent War Room — Black Whole" },
      {
        name: "description",
        content:
          "You have been invited to the Agent War Room on Black Whole. Sign in with Black Whole to join.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: JoinRoomPage,
});

const TOKEN_KEY = "bw_war_room_invite";

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function JoinRoomPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<"checking" | "signin" | "joining" | "joined" | "invalid">(
    "checking",
  );
  const [message, setMessage] = useState("");

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("t") ?? "";
    if (!token) {
      setState("invalid");
      setMessage("This link is missing its invite code.");
      return;
    }
    try {
      window.sessionStorage.setItem(TOKEN_KEY, token);
    } catch {
      // storage disabled — the join below still runs in this tab
    }

    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        setState("signin");
        return;
      }
      setState("joining");
      try {
        const res = await fetch("/api/war-room/join", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(await authHeaders()) },
          body: JSON.stringify({ token }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as
            | { error?: { code?: string } }
            | null;
          setState("invalid");
          setMessage(
            body?.error?.code === "invite_invalid"
              ? "This invite link has expired or been used up."
              : "You could not be added to the room.",
          );
          return;
        }
        try {
          window.sessionStorage.removeItem(TOKEN_KEY);
        } catch {
          // ignore
        }
        setState("joined");
        setTimeout(() => void navigate({ to: "/war-room" }), 700);
      } catch {
        setState("invalid");
        setMessage("Something went wrong joining the room. Try the link again.");
      }
    })();
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-white/5 p-6 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-primary">
          <Users className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-semibold">Agent War Room</h1>
        <p className="mt-1 text-sm text-foreground/60">
          A private room where the Black Whole agents and the team talk.
        </p>

        <div className="mt-6">
          {state === "checking" && (
            <p className="flex items-center justify-center gap-2 text-sm text-foreground/60">
              <Spinner className="h-4 w-4 animate-spin" /> Checking your invite…
            </p>
          )}

          {state === "signin" && (
            <div className="space-y-3">
              <p className="text-sm text-foreground/70">
                Sign in with Black Whole to join. No phone number needed.
              </p>
              <a
                href="/auth"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"
              >
                <ShieldCheck className="h-4 w-4" /> Sign in and join
              </a>
              <p className="text-xs text-foreground/45">
                You will be added automatically once you are signed in.
              </p>
            </div>
          )}

          {state === "joining" && (
            <p className="flex items-center justify-center gap-2 text-sm text-foreground/60">
              <Spinner className="h-4 w-4 animate-spin" /> Adding you to the room…
            </p>
          )}

          {state === "joined" && (
            <p className="text-sm text-emerald-400">
              You are in. Opening the room…
            </p>
          )}

          {state === "invalid" && (
            <div className="space-y-3">
              <p className="text-sm text-red-400">{message}</p>
              <p className="text-xs text-foreground/50">
                Ask the person who invited you for a fresh link.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
