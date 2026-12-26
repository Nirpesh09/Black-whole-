import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { getMyModeration, logActivity } from "@/lib/moderation.functions";
import { supabase } from "@/integrations/supabase/client";

type Mod = {
  status: "active" | "suspended" | "banned";
  reason: string | null;
  suspended_until: string | null;
};

/**
 * Blocks suspended / banned accounts and logs a session activity (IP/UA/country)
 * once per mount. Wraps the authenticated app surface.
 */
export function AccountGate({ children }: { children: React.ReactNode }) {
  const check = useServerFn(getMyModeration);
  const log = useServerFn(logActivity);
  const [mod, setMod] = useState<Mod | null>(null);
  const [loading, setLoading] = useState(true);
  const logged = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const m = (await check()) as Mod;
        setMod(m);
      } catch (e) {
        // Ban enforcement in the auth middleware throws for banned
        // accounts/IPs — that is a ban, not a transient error. Fail
        // closed with the banned screen instead of waving them in.
        const msg = e instanceof Error ? e.message : "";
        if (/restricted for this account or network/i.test(msg)) {
          setMod({ status: "banned", reason: msg, suspended_until: null });
        } else {
          setMod(null);
        }
      } finally {
        setLoading(false);
      }
      if (!logged.current) {
        logged.current = true;
        log({ data: { actionType: "session" } }).catch(() => {});
      }
    })();
  }, [check, log]);

  if (loading)
    return (
      <div role="status" className="grid min-h-screen place-items-center">
        Checking account access…
      </div>
    );
  if (!mod)
    return (
      <div role="alert" className="grid min-h-screen place-items-center">
        <div>
          Could not verify account access.{" "}
          <button type="button" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      </div>
    );

  if (mod && mod.status !== "active") {
    const banned = mod.status === "banned";
    return (
      <div className="grid min-h-screen place-items-center px-6" style={{ background: "#FAFAF8" }}>
        <div
          className="max-w-md rounded-2xl border bg-white p-8 text-center"
          style={{ borderColor: "#E5E5E0" }}
        >
          <div
            className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full"
            style={{ background: banned ? "#FEE2E2" : "#FEF3C7" }}
          >
            <span className="text-xl">{banned ? "⛔" : "⏸️"}</span>
          </div>
          <h1 className="text-xl font-bold" style={{ color: "#1A1A1A" }}>
            {banned ? "Account banned" : "Account suspended"}
          </h1>
          <p className="mt-2 text-sm" style={{ color: "#6B6B6B" }}>
            {mod.reason ||
              (banned
                ? "Access to this account has been restricted."
                : "Access to this account is temporarily suspended.")}
          </p>
          <p className="mt-3 text-sm" style={{ color: "#6B6B6B" }}>
            Think this is a mistake? Contact{" "}
            <a href="mailto:support@blackwhole.online" className="text-[#6366F1] underline">
              support@blackwhole.online
            </a>{" "}
            with your account email and explanation so support can review your appeal.
          </p>
          {!banned && mod.suspended_until && (
            <p className="mt-2 text-sm" style={{ color: "#6B6B6B" }}>
              Access returns on <strong>{new Date(mod.suspended_until).toLocaleString()}</strong>.
            </p>
          )}
          <button
            onClick={() => supabase.auth.signOut({ scope: "global" })}
            className="mt-5 rounded-full bg-[#6366F1] px-4 py-2 text-sm font-medium text-white"
          >
            Sign out
          </button>
          <div className="mt-3">
            <Link
              to="/"
              onClick={(e) => {
                if (typeof window !== "undefined" && window.history.length > 1) {
                  e.preventDefault();
                  window.history.back();
                }
              }}
              className="text-sm text-[#6366F1] underline"
            >
              Back to home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
