import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, ArrowLeft, MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { WarpLogo } from "@/components/WarpLogo";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Reset password — Black Hole" },
      { name: "description", content: "Reset your Black Hole account password." },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/forgot-password" }],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    // If arriving from a recovery email link, the hash contains type=recovery.
    if (typeof window !== "undefined" && window.location.hash.includes("type=recovery")) {
      setIsRecovery(true);
    }
  }, []);

  async function handleSendReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setSent(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send reset email");
    } finally {
      setLoading(false);
    }
  }

  async function handleSetNewPassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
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
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Update password"}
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
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send reset link"}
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
