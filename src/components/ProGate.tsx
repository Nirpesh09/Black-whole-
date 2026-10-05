import { useState, type ReactNode } from "react";
import { Lock, Sparkles } from "lucide-react";
import { useSubscription } from "@/hooks/useSubscription";
import { useMe } from "@/hooks/use-me";
import { useAuth } from "@/hooks/use-auth";
import { WarpLogo } from "@/components/WarpLogo";
import { PremiumModal } from "@/components/premium/PremiumModal";

export function ProGate({ children }: { children: ReactNode }) {
  const { isPro, loading } = useSubscription();
  const { user } = useAuth();
  const { data: me, isLoading: meLoading } = useMe(!!user);
  const isOwner = !!me?.isOwner;
  const [upgradeOpen, setUpgradeOpen] = useState(true);

  // TEMPORARY live-QA allowlist (Nirpesh's disposable test account) — remove
  // after E2E verification. Mirrors the server allowlist in
  // src/routes/api/superagent-chat.ts.
  const QA_ALLOW_EMAILS = new Set(["warpai099+bhxraytest@gmail.com"]);
  const qaAllowed = !!user?.email && QA_ALLOW_EMAILS.has(String(user.email).toLowerCase());

  // Owners (admins) always have full access regardless of subscription.
  if (isOwner || qaAllowed) return <>{children}</>;

  if (loading || meLoading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-foreground">
        <div
          className="h-12 w-12 rounded-full border-[3px] border-primary/30 border-t-primary"
          style={{ animation: "spin 0.8s linear infinite" }}
        />
        <p className="text-sm opacity-70">Checking access…</p>
        <style>{"@keyframes spin{to{transform:rotate(360deg)}}"}</style>
      </div>
    );
  }

  if (!isPro && !qaAllowed) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center text-foreground">
        <div className="relative mb-6">
          <WarpLogo size={72} />
          <span className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-card ring-1 ring-primary/40">
            <Lock className="h-3.5 w-3.5 text-primary" />
          </span>
        </div>
        <h1 className="mb-2 font-display text-2xl font-bold">This is a paid feature</h1>
        <p className="mb-6 max-w-md text-sm text-muted-foreground">
          Black Hole Agent and the advanced automation tools come with Pro. Premium adds Ultra — the most
          capable reasoning model Black Hole can run.
        </p>
        <button
          type="button"
          onClick={() => setUpgradeOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground transition hover:opacity-90"
        >
          <Sparkles className="h-4 w-4" />
          See plans
        </button>

        <PremiumModal open={upgradeOpen} reason="pro" onClose={() => setUpgradeOpen(false)} />
      </div>
    );
  }

  return <>{children}</>;
}

export default ProGate;
