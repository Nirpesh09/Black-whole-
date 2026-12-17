import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { HumanCheck } from "@/components/auth/HumanCheck";
import { getSiteGateConfig } from "@/lib/site-gate.functions";
import { completeBotChallengeFn } from "@/lib/bot-gate.functions";
import { safeReturnPath } from "@/lib/bot-gate-shared";

// Dedicated Cloudflare checkbox page. Normal users never see this: the
// invisible backend bot gate only sends flagged (cheap-bot-like) traffic
// here. Passing the checkbox sets the verified/clearance cookies and
// returns the person to login.

export const Route = createFileRoute("/verify")({
  validateSearch: (search: Record<string, unknown>) => ({
    ...(typeof search.return === "string" ? { return: search.return } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Security check — Black Whole" },
      { name: "robots", content: "noindex, follow" },
    ],
  }),
  component: VerifyPage,
});

function VerifyPage() {
  const navigate = useNavigate();
  const { return: returnParam } = Route.useSearch();
  const returnTo = safeReturnPath(returnParam);
  const runGateConfig = useServerFn(getSiteGateConfig);
  const runComplete = useServerFn(completeBotChallengeFn);
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [status, setStatus] = useState<"waiting" | "checking" | "failed">("waiting");
  const [widgetKey, setWidgetKey] = useState(0);
  const completingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    runGateConfig()
      .then((c) => { if (!cancelled) setSiteKey(c.siteKey || ""); })
      .catch(() => { if (!cancelled) setSiteKey(""); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onToken = async (token: string) => {
    if (!token || completingRef.current) return;
    completingRef.current = true;
    setStatus("checking");
    try {
      const result = await runComplete({ data: { token, returnTo } });
      if (result.ok) {
        // Full navigation so the new cookies are picked up everywhere.
        window.location.assign(result.returnTo);
        return;
      }
      setStatus("failed");
    } catch {
      setStatus("failed");
    }
    completingRef.current = false;
    setWidgetKey((k) => k + 1);
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
      <div className="space-y-2">
        <h1 className="font-serif text-3xl font-light tracking-tight text-foreground">
          One quick security check
        </h1>
        <p className="mx-auto max-w-sm text-sm text-muted-foreground">
          Our backend flagged this visit as possibly automated. Complete the
          Cloudflare check and you will go straight back to sign in.
        </p>
      </div>
      <HumanCheck
        key={widgetKey}
        siteKey={siteKey}
        onToken={onToken}
        onWidgetUnavailable={() => setStatus("failed")}
      />
      {status === "checking" && (
        <p className="text-sm text-muted-foreground">Checking…</p>
      )}
      {status === "failed" && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            The check could not be completed in this browser. Try again, or
            return to sign in and retry from there.
          </p>
          <button
            type="button"
            className="text-sm font-semibold text-foreground underline"
            onClick={() => navigate({ to: "/auth" })}
          >
            Back to sign in
          </button>
        </div>
      )}
    </main>
  );
}
