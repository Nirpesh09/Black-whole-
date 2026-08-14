import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import {
  completeOnboarding,
  USER_ROLES,
  REFERRAL_SOURCES,
} from "@/lib/security.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WarpLogo } from "@/components/WarpLogo";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({
    meta: [
      { title: "Welcome to Warp — set up your account" },
      { name: "description", content: "Tell us a little about you so Warp can tailor your workspace." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Onboarding,
});

function Onboarding() {
  const navigate = useNavigate();
  const save = useServerFn(completeOnboarding);
  const [displayName, setDisplayName] = useState("");
  const [userRole, setUserRole] = useState<(typeof USER_ROLES)[number] | "">("");
  const [source, setSource] = useState<(typeof REFERRAL_SOURCES)[number] | "">("");
  const [other, setOther] = useState("");
  const [saving, setSaving] = useState(false);

  const valid =
    displayName.trim().length >= 2 &&
    userRole !== "" &&
    source !== "" &&
    (source !== "Other" || other.trim().length > 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || userRole === "" || source === "") return;
    setSaving(true);
    const res = await save({
      data: {
        displayName: displayName.trim(),
        userRole,
        referralSource: source,
        referralSourceOther: source === "Other" ? other.trim() : undefined,
      },
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    navigate({ to: "/agent", replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5] px-4 py-10">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-2xl border border-[#E5E3DE] bg-white p-7 shadow-sm"
      >
        <WarpLogo size={40} />
        <h1 className="mt-4 text-xl font-semibold text-[#1C1917]">Welcome to Warp</h1>
        <p className="mt-1 text-sm text-[#78716C]">
          Three quick questions — we only ask once.
        </p>

        <label className="mt-6 block text-sm font-medium text-[#1C1917]">Display name</label>
        <Input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="How should we call you?"
          className="mt-1.5"
          maxLength={60}
        />

        <p className="mt-5 text-sm font-medium text-[#1C1917]">What best describes you?</p>
        <div className="mt-2 grid gap-2">
          {USER_ROLES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setUserRole(r)}
              className="rounded-xl border px-3 py-2 text-left text-sm transition"
              style={{
                borderColor: userRole === r ? "#F2532A" : "#E5E3DE",
                background: userRole === r ? "rgba(242,83,42,0.06)" : "#fff",
                color: "#1C1917",
              }}
            >
              {r}
            </button>
          ))}
        </div>

        <p className="mt-5 text-sm font-medium text-[#1C1917]">Where did you hear about Warp?</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {REFERRAL_SOURCES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSource(s)}
              className="rounded-full border px-3 py-1.5 text-xs font-medium transition"
              style={{
                borderColor: source === s ? "#F2532A" : "#E5E3DE",
                background: source === s ? "rgba(242,83,42,0.08)" : "#fff",
                color: "#1C1917",
              }}
            >
              {s}
            </button>
          ))}
        </div>
        {source === "Other" && (
          <Input
            value={other}
            onChange={(e) => setOther(e.target.value)}
            placeholder="Tell us where"
            className="mt-2"
            maxLength={120}
          />
        )}

        <Button type="submit" className="mt-7 w-full" disabled={!valid || saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Start building"}
        </Button>
      </form>
    </div>
  );
}
