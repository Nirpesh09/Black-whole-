import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, MailCheck } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { supabase } from "@/integrations/supabase/client";
import { WarpLogo } from "@/components/WarpLogo";
import { changePasswordSecure, requestPasswordResetSecure } from "@/lib/security.functions";
import { validatePasswordPolicy } from "@/lib/password-policy";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Reset password — Black Whole" },
      { name: "description", content: "Reset your Black Whole account password." },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/forgot-password" }],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const navigate = useNavigate();
  const changePassword = useServerFn(changePasswordSecure);
  const requestReset = useServerFn(requestPasswordResetSecure);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    // Bug: this only checked location.hash, but Supabase can deliver the
    // recovery link with `type=recovery` in the query string instead of the
    // hash (the reset-password page already checked both). Missing the query
    // string form meant some recovery links landed users back on the "send
    // reset email" screen instead of the "set new password" screen.
    if (
      typeof window !== "undefined" &&
      (window.location.hash.includes("type=recovery") ||
        window.location.search.includes("type=recovery") ||
        window.location.hash.includes("access_token") ||
        window.location.search.includes("code="))
    ) {
      setIsRecovery(true);
    }
  }, []);

  async function handleSendReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      // App-owned reset: the email comes from Black Whole's own address.
      await requestReset({ data: { email } });
      setSent(true);
    } catch {
      // Fallback only if the server path itself is unreachable.
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setSent(true);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not send reset email");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleSetNewPassword(e: React.FormEvent) {
    e.preventDefault();
    // Bug: this required only 6 characters and called supabase.auth.updateUser
    // directly, bypassing the app's real password policy (PASSWORD_MIN = 10 +
    // complexity, enforced everywhere else via changePasswordSecure). Fixed to
    // use the same validation and server function as the settings page.
    const policyError = validatePasswordPolicy(newPassword);
    if (policyError) {
      toast.error(policyError);
      return;
    }
    setLoading(true);
    try {
      const res = await changePassword({ data: { password: newPassword } });
      if (!res.ok) throw new Error(res.error);
      toast.success("Password updated. You're signed in.");
      navigate({ to: "/" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update password");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      id="main-content"
      className="flex min-h-screen items-center justify-center px-6"
      style={{ background: "linear-gradient(160deg, #07070f 0%, #1a1a2e 100%)" }}
    >
      <div
        className="w-full max-w-sm rounded-2xl border p-7"
        style={{
          background: "rgba(255,255,255,0.03)",
          backdropFilter: "blur(20px)",
          borderColor: "rgba(255,255,255,0.08)",
        }}
      >
        <div className="mb-5 flex justify-center">
          <WarpLogo size={48} />
        </div>

        {isRecovery ? (
          <>
            <h1 className="text-center text-2xl font-bold text-[#e2e8f0]">Set a new password</h1>
            <form onSubmit={handleSetNewPassword} className="mt-6 space-y-4">
              <input
                type="password"
                required
                autoComplete="new-password"
                placeholder="New password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border bg-[rgba(255,255,255,0.03)] px-3 py-3 text-sm text-[#e2e8f0] outline-none focus:border-[#6366f1]"
                style={{ borderColor: "rgba(255,255,255,0.1)" }}
              />
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-70"
                style={{ background: "linear-gradient(135deg,#6366f1,#7c3aed)" }}
              >
                {loading ? <Spinner className="h-4 w-4 animate-spin" /> : "Update password"}
              </button>
            </form>
          </>
        ) : sent ? (
          <div className="text-center">
            <MailCheck className="mx-auto h-10 w-10 text-[#818cf8]" />
            <h1 className="mt-3 text-xl font-bold text-[#e2e8f0]">Check your inbox</h1>
            <p className="mt-2 text-sm text-[#94a3b8]">
              We sent a password reset link to <span className="text-[#e2e8f0]">{email}</span>.
            </p>
          </div>
        ) : (
          <>
            <h1 className="text-center text-2xl font-bold text-[#e2e8f0]">Reset your password</h1>
            <p className="mt-1 text-center text-sm text-[#94a3b8]">
              Enter your email and we'll send you a reset link.
            </p>
            <form onSubmit={handleSendReset} className="mt-6 space-y-4">
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border bg-[rgba(255,255,255,0.03)] px-3 py-3 text-sm text-[#e2e8f0] outline-none focus:border-[#6366f1]"
                style={{ borderColor: "rgba(255,255,255,0.1)" }}
              />
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-70"
                style={{ background: "linear-gradient(135deg,#6366f1,#7c3aed)" }}
              >
                {loading ? <Spinner className="h-4 w-4 animate-spin" /> : "Send reset link"}
              </button>
            </form>
          </>
        )}

        <Link
          to="/auth"
          search={{ redirect: undefined }}
          className="mt-5 flex items-center justify-center gap-1.5 text-sm text-[#818cf8] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
        </Link>
      </div>
    </main>
  );
}
