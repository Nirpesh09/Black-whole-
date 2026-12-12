import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { WarpLogo } from "@/components/WarpLogo";
import { changePasswordSecure } from "@/lib/security.functions";
import { validatePasswordPolicy } from "@/lib/password-policy";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password — Black Whole" },
      { name: "description", content: "Securely choose a new password for your Black Whole account." },
      { property: "og:title", content: "Choose a new password — Black Whole" },
      { property: "og:description", content: "Securely reset your Black Whole account password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/reset-password" }],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const changePassword = useServerFn(changePasswordSecure);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [ready, setReady] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    let readyFlag = false;
    const markReady = () => {
      if (!active || readyFlag) return;
      readyFlag = true;
      setReady(true);
    };
    const { hash, search } = window.location;
    const recovery = hash.includes("type=recovery") || search.includes("type=recovery");
    const hasToken = hash.includes("access_token") || search.includes("code=");
    // Own-domain reset links carry a one-time token hash: redeem it here —
    // the resulting PASSWORD_RECOVERY event marks the form ready below.
    const hashParams = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
    const tokenHash = hashParams.get("token_hash");
    if (tokenHash) {
      void supabase.auth
        .verifyOtp({ token_hash: tokenHash, type: "recovery" })
        .then(({ error: otpError }) => {
          if (active && !otpError) markReady();
        });
    }
    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") markReady();
    });
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session && (recovery || hasToken)) markReady();
    });
    // Only declare the link dead once any in-flight token exchange has had
    // time to settle — the old code marked it invalid immediately whenever
    // the URL lacked an explicit type=recovery marker, racing the exchange.
    const failTimer = window.setTimeout(() => {
      if (active && !readyFlag) setInvalid(true);
    }, 6000);
    return () => {
      active = false;
      window.clearTimeout(failTimer);
      subscription.subscription.unsubscribe();
    };
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    // Policy is enforced server-side by changePasswordSecure (audit 2.2):
    // the old code validated only in this browser and then called
    // supabase.auth.updateUser directly, so a valid recovery session via
    // a direct API call could set a weak password. The recovery session
    // redeemed above IS visible to the server fn — its Bearer token
    // travels with the call (same pattern as forgot-password.tsx) — so
    // the server round-trip works and the policy can no longer be
    // bypassed. The client-side check stays as instant feedback.
    const policyError = validatePasswordPolicy(password);
    if (policyError) return toast.error(policyError);
    if (password !== confirm) return toast.error("Passwords do not match.");
    setLoading(true);
    try {
      const res = await changePassword({ data: { password } });
      if (!res.ok) throw new Error(res.error);
      toast.success("Password updated successfully.");
      navigate({ to: "/agent", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update password");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main id="main-content" className="flex min-h-screen items-center justify-center bg-background px-6 py-12">
      <div className="w-full max-w-sm border border-border bg-card p-7 shadow-sm">
        <div className="mb-6 flex justify-center"><WarpLogo size={46} /></div>
        <LockKeyhole className="mx-auto h-7 w-7 text-primary" />
        <h1 className="mt-3 text-center text-2xl font-bold text-foreground">Choose a new password</h1>
        {invalid ? (
          <div className="mt-5 text-center">
            <p className="text-sm text-muted-foreground">This recovery link is missing or has expired.</p>
            <Link to="/forgot-password" className="mt-4 inline-flex text-sm font-semibold text-primary hover:underline">Request a new link</Link>
          </div>
        ) : !ready ? (
          <div className="mt-6 flex items-center justify-center gap-2 text-sm text-muted-foreground"><Spinner className="h-4 w-4 animate-spin" /> Verifying recovery link…</div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-3">
            <input type="password" required autoComplete="new-password" placeholder="New password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring" />
            <input type="password" required autoComplete="new-password" placeholder="Confirm new password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring" />
            <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              {loading ? <Spinner className="h-4 w-4 animate-spin" /> : "Update password"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}