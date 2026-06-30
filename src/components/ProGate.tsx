import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Lock, Sparkles } from "lucide-react";
import { useSubscription } from "@/hooks/useSubscription";
import { useMe } from "@/hooks/use-me";
import { useAuth } from "@/hooks/use-auth";
import { WarpLogo } from "@/components/WarpLogo";

export function ProGate({ children }: { children: ReactNode }) {
  const { isPro, loading } = useSubscription();
  const { user } = useAuth();
  const { data: me, isLoading: meLoading } = useMe(!!user);
  const isOwner = !!me?.isOwner;

  // Owners (admins) always have full access regardless of subscription.
  if (isOwner) return <>{children}</>;

  if (loading || meLoading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-[#e2e8f0]">
        <div
          className="h-12 w-12 rounded-full border-[3px] border-[#6366f1]/30 border-t-[#6366f1]"
          style={{ animation: "spin 0.8s linear infinite" }}
        />
        <p className="text-sm opacity-70">Checking access…</p>
        <style>{"@keyframes spin{to{transform:rotate(360deg)}}"}</style>
      </div>
    );
  }

  if (!isPro) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center text-[#e2e8f0]">
        <div className="relative mb-6">
          <WarpLogo size={72} />
          <span className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-[#1e1e3a] ring-1 ring-[#6366f1]/40">
            <Lock className="h-3.5 w-3.5 text-[#818cf8]" />
          </span>
        </div>
        <h1 className="mb-2 text-2xl font-bold">This is a Pro feature</h1>
        <p className="mb-6 max-w-md text-sm opacity-70">
          Warp Agent and other advanced automation tools are available on the Pro
          plan. Upgrade to unlock unlimited builds and your 24/7 AI agent.
        </p>
        <Link
          to="/pricing"
          className="inline-flex items-center gap-2 rounded-xl bg-[#6366f1] px-6 py-3 font-semibold text-white transition hover:bg-[#5457e5]"
        >
          <Sparkles className="h-4 w-4" />
          Upgrade to Pro
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}

export default ProGate;
