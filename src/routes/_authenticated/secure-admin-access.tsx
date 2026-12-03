import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Fingerprint, ScanFace, ShieldAlert, ShieldCheck } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { startRegistration, startAuthentication } from "@simplewebauthn/browser";
import {
  startBiometricRegistration,
  finishBiometricRegistration,
  startBiometricVerification,
  finishBiometricVerification,
} from "@/lib/biometric.functions";
import {
  getAdminEntryState,
  lockAdminConsole,
  unlockAdminConsole,
  verifyAdminStepUp,
} from "@/lib/secure-admin.functions";
import { AdminDevicesPanel } from "@/components/admin/AdminDevicesPanel";

/** Stable, non-identifying browser signal mixed into the server fingerprint. */
function browserSignal(): string {
  if (typeof window === "undefined") return "";
  const n = window.navigator;
  return [
    `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}`,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    n.hardwareConcurrency ?? "",
    n.platform ?? "",
  ].join("|");
}
import { AdminPage } from "@/components/admin/AdminConsole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/secure-admin-access")({
  head: () => ({
    meta: [
      { title: "Restricted access" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "description", content: "Restricted area." },
    ],
  }),
  component: SecureAdminAccess,
});

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5] px-4">
      <div className="w-full max-w-sm rounded-2xl border border-[#E5E3DE] bg-white p-7 shadow-sm">
        {children}
      </div>
    </div>
  );
}

/** Explains, in plain words, why a browser refused the scan. */
function biometricMessage(err: unknown): string {
  const name = (err as { name?: string } | null)?.name ?? "";
  if (name === "NotAllowedError")
    return "The scan was cancelled or blocked. If this page is inside a preview frame, open it in its own browser tab and try again.";
  if (name === "InvalidStateError") return "This device is already registered on your account.";
  if (name === "SecurityError")
    return "This address can't use face or fingerprint sign-in. Open the site on its real domain over https.";
  if (name === "NotSupportedError") return "This device has no face or fingerprint scanner available.";
  return err instanceof Error ? err.message : "The scan did not complete.";
}

const POSITION_LABEL = {
  owner: "Owner",
  super_admin: "Super admin",
  admin: "Admin",
  moderator: "Moderator",
} as const;

const POSITION_POWERS: Record<string, string> = {
  Owner: "Full control of Black Whole: staff, browsers, users, credits, Black Whole Master and every setting.",
  "Super admin": "Users, credits, bans and Black Whole Master.",
  Admin: "Users, credits, bans and moderation tools.",
  Moderator: "Review users and activity. Changes need an admin.",
};

/** Shown once per unlocked admin session. */
function WelcomeHub({ position }: { position: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      if (!sessionStorage.getItem("bh.hub.welcomed")) setOpen(true);
    } catch {
      setOpen(true);
    }
  }, []);
  if (!open) return null;
  const close = () => {
    try {
      sessionStorage.setItem("bh.hub.welcomed", "1");
    } catch {
      /* storage blocked */
    }
    setOpen(false);
  };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="hub-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-[#E5E3DE] bg-white p-7 text-center shadow-xl">
        <ShieldCheck className="mx-auto h-8 w-8 text-[#16a34a]" />
        <h2 id="hub-title" className="mt-3 text-xl font-semibold text-[#1A1A1A]">Welcome to the Work Central Hub</h2>
        <p className="mt-3 inline-block rounded-full bg-[#F7F7F5] px-3 py-1 text-sm font-medium text-[#1A1A1A]">
          Your position: {position}
        </p>
        <p className="mt-3 text-sm text-[#6B6B6B]">{POSITION_POWERS[position]}</p>
        <Button className="mt-5 w-full" onClick={close}>Enter the hub</Button>
      </div>
    </div>
  );
}

function SecureAdminAccess() {
  const qc = useQueryClient();
  const fetchState = useServerFn(getAdminEntryState);
  const lock = useServerFn(lockAdminConsole);
  const unlockWithCode = useServerFn(unlockAdminConsole);
  const beginRegister = useServerFn(startBiometricRegistration);
  const completeRegister = useServerFn(finishBiometricRegistration);
  const beginVerify = useServerFn(startBiometricVerification);
  const completeVerify = useServerFn(finishBiometricVerification);
  const confirmStepUp = useServerFn(verifyAdminStepUp);
  const [stepUp, setStepUp] = useState(false);
  const [emailCode, setEmailCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [useCode, setUseCode] = useState(false);
  const [support, setSupport] = useState<{ ready: boolean; framed: boolean } | null>(null);

  // Feedback for the one-click approval link in the owner's email. Without this
  // a click just dropped the person back on the same page with no sign that
  // anything happened — which read as "it keeps denying me".
  useEffect(() => {
    if (typeof window === "undefined") return;
    const outcome = new URLSearchParams(window.location.search).get("device");
    if (!outcome) return;
    if (outcome === "approved") {
      toast.success("Browser approved. Loading the console…");
      void qc.invalidateQueries({ queryKey: ["adminEntryState"] });
    } else if (outcome === "invalid") {
      toast.error("That approval link is invalid or has expired. Ask the owner to approve this browser again.");
    } else if (outcome === "missing") {
      toast.error("That browser is no longer on the list. Ask the owner to approve it again.");
    } else {
      toast.error("The approval could not be saved. Try the owner's console instead.");
    }
  }, [qc]);

  // Real capability probe: WebAuthn needs a secure context, a platform
  // authenticator, and a top-level (or permitted) browsing context.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const framed = typeof window !== "undefined" && window.top !== window.self;
      let ready = false;
      try {
        ready =
          typeof window !== "undefined" &&
          window.isSecureContext &&
          typeof window.PublicKeyCredential !== "undefined" &&
          (await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
      } catch {
        ready = false;
      }
      if (!cancelled) setSupport({ ready, framed });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function enrolDevice() {
    setBusy(true);
    try {
      const { options } = await beginRegister({});
      const attestation = await startRegistration({ optionsJSON: options as never });
      const res = await completeRegister({ data: { response: attestation, label: "Admin device" } });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success("Biometric device registered.");
        void qc.invalidateQueries({ queryKey: ["adminEntryState"] });
      }
    } catch (err) {
      toast.error(biometricMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function verifyDevice() {
    setBusy(true);
    try {
      const start = await beginVerify({});
      if (!start.ok) {
        toast.error(start.error);
        return;
      }
      const assertion = await startAuthentication({ optionsJSON: start.options as never });
      const res = await completeVerify({ data: { response: assertion, grantAdmin: true, fp: browserSignal() } });
      if (!res.ok) toast.error(res.error);
      else toast.success("Verified.");
      void qc.invalidateQueries({ queryKey: ["adminEntryState"] });
    } catch (err) {
      toast.error(biometricMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitCode() {
    setBusy(true);
    try {
      const res = await unlockWithCode({ data: { code, fp: browserSignal() } });
      if (!res.ok) {
        toast.error(res.error);
        if ("stepUp" in res && res.stepUp) setStepUp(true);
        void qc.invalidateQueries({ queryKey: ["adminEntryState"] });
      } else {
        setCode("");
        void qc.invalidateQueries({ queryKey: ["adminEntryState"] });
      }
    } finally {
      setBusy(false);
    }
  }


  async function submitEmailCode() {
    setBusy(true);
    try {
      const res = await confirmStepUp({ data: { code: emailCode, fp: browserSignal() } });
      if (!res.ok) toast.error(res.error);
      else {
        setStepUp(false);
        setEmailCode("");
        toast.success("Browser trusted.");
      }
      void qc.invalidateQueries({ queryKey: ["adminEntryState"] });
    } finally {
      setBusy(false);
    }
  }

  const { data: state, isLoading } = useQuery({
    queryKey: ["adminEntryState"],
    queryFn: () => fetchState({ data: { fp: browserSignal() } }),
    refetchInterval: 60_000,
  });

  if (isLoading) {
    return (
      <Shell>
        <p className="flex items-center gap-2 text-sm text-[#6B6B6B]">
          <Spinner className="h-4 w-4 animate-spin" /> Checking access…
        </p>
      </Shell>
    );
  }

  // Deliberately identical messaging for non-admins and blocked visitors.
  if (!state?.isAdmin) {
    return (
      <Shell>
        <ShieldAlert className="h-6 w-6 text-[#ef4444]" />
        <h1 className="mt-3 text-lg font-semibold text-[#1A1A1A]">Restricted</h1>
        <p className="mt-1 text-sm text-[#6B6B6B]">This area is not available for your account.</p>
        <Link to="/agent" className="mt-4 inline-block text-sm font-medium text-[#6366F1] underline">
          Back to Black Whole
        </Link>
      </Shell>
    );
  }

  if (state.blocked) {
    return (
      <Shell>
        <ShieldAlert className="h-6 w-6 text-[#ef4444]" />
        <h1 className="mt-3 text-lg font-semibold text-[#1A1A1A]">Temporarily blocked</h1>
        <p className="mt-1 text-sm text-[#6B6B6B]">
          Too many failed attempts from this network. Try again in {state.blockedMinutes} minutes.
        </p>
      </Shell>
    );
  }

  if (state.gate !== "ok") {
    const title =
      state.gate === "vpn"
        ? "VPN detected"
        : state.gate === "host"
          ? "Wrong address"
          : String(state.gate) === "allowlist"
            ? "Account not permitted"
            : "Browser not approved";
    return (
      <Shell>
        <ShieldAlert className="h-6 w-6 text-[#ef4444]" />
        <h1 className="mt-3 text-lg font-semibold text-[#1A1A1A]">{title}</h1>
        <p className="mt-1 text-sm text-[#6B6B6B]">{state.gateMessage}</p>
        {state.gate === "pending" && (
          <p className="mt-2 text-xs text-[#6B6B6B]">
            The account owner gets an email with a one-click approve link for this browser, and can also approve it in
            Admin → Trusted browsers. This page re-checks every minute — nothing else is needed.
          </p>
        )}
        {state.gate === "vpn" && (
          <p className="mt-2 text-xs text-[#6B6B6B]">This attempt was recorded in the security log.</p>
        )}
      </Shell>
    );
  }

  if (stepUp) {
    return (
      <Shell>
        <ShieldCheck className="h-6 w-6 text-[#F2532A]" />
        <h1 className="mt-3 text-lg font-semibold text-[#1A1A1A]">Check your email</h1>
        <p className="mt-1 text-sm text-[#6B6B6B]">Enter the one-time code we emailed you to trust this browser.</p>
        <Input
          className="mt-4"
          value={emailCode}
          onChange={(e) => setEmailCode(e.target.value)}
          placeholder="Email code"
          autoComplete="one-time-code"
        />
        <Button className="mt-3 w-full" onClick={submitEmailCode} disabled={busy || emailCode.length < 4}>
          {busy ? <Spinner className="h-4 w-4 animate-spin" /> : "Verify"}
        </Button>
      </Shell>
    );
  }

  if (state.hasGrant) {
    const position = POSITION_LABEL[state.staffRole ?? "moderator"];
    return (
      <div>
        <WelcomeHub position={position} />
        <div className="flex items-center justify-between border-b border-[#E5E3DE] bg-white px-5 py-2.5">
          <span className="flex items-center gap-2 text-xs font-medium text-[#16a34a]">
            <ShieldCheck className="h-3.5 w-3.5" /> Work Central Hub · {position} · expires after 30 minutes idle
          </span>
          {(state.staffRole === "owner" || state.staffRole === "super_admin") && (
            <Link to="/warp-master" className="text-xs font-medium text-[#6366F1] underline">
              Open Black Whole Master
            </Link>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await lock({});
              void qc.invalidateQueries({ queryKey: ["adminEntryState"] });
            }}
          >
            Lock console
          </Button>
        </div>
        {state.isOwner && <AdminDevicesPanel />}
        <AdminPage />
      </div>
    );
  }

  const CodeFallback = state.hasMfa ? (
    <div className="mt-5 border-t border-[#E5E3DE] pt-4">
      {useCode ? (
        <div className="space-y-2">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="6-digit code or recovery code"
            autoComplete="one-time-code"
            onKeyDown={(e) => {
              if (e.key === "Enter" && code.length >= 6) void submitCode();
            }}
          />
          <Button className="w-full" onClick={submitCode} disabled={busy || code.length < 6}>
            {busy ? <Spinner className="h-4 w-4 animate-spin" /> : "Unlock with code"}
          </Button>
        </div>
      ) : (
        <button
          className="w-full text-center text-xs font-medium text-[#6366F1] underline"
          onClick={() => setUseCode(true)}
        >
          Use your two-factor code instead
        </button>
      )}
    </div>
  ) : null;

  const NotSupported = support && !support.ready ? (
    <p className="mt-3 rounded-lg bg-[#FFF4EC] p-3 text-[12px] leading-relaxed text-[#8a5a3b]">
      {support.framed
        ? "Face and fingerprint sign-in is blocked inside a preview frame. Open this page in its own browser tab to scan."
        : "This browser or device has no face or fingerprint scanner available for this site."}
    </p>
  ) : null;

  if (!state.hasBiometric) {
    return (
      <Shell>
        <ScanFace className="h-6 w-6 text-[#F2532A]" />
        <h1 className="mt-3 text-lg font-semibold text-[#1A1A1A]">Register your biometrics</h1>
        <p className="mt-1 text-sm text-[#6B6B6B]">
          Admin access uses your device's face or fingerprint scan. Register this device once — the
          credential stays on your account and is checked on every entry.
        </p>
        <Button
          className="mt-5 w-full"
          onClick={enrolDevice}
          disabled={busy || support?.ready === false}
        >
          {busy ? <Spinner className="h-4 w-4 animate-spin" /> : (<><Fingerprint className="mr-2 h-4 w-4" /> Scan face or fingerprint</>)}
        </Button>
        {NotSupported}
        {CodeFallback}
      </Shell>
    );
  }

  return (
    <Shell>
      <ScanFace className="h-6 w-6 text-[#F2532A]" />
      <h1 className="mt-3 text-lg font-semibold text-[#1A1A1A]">Biometric verification</h1>
      <p className="mt-1 text-sm text-[#6B6B6B]">
        Scan your face or fingerprint to open the console for 30 minutes.
      </p>
      <Button
        className="mt-5 w-full"
        onClick={verifyDevice}
        disabled={busy || support?.ready === false}
      >
        {busy ? <Spinner className="h-4 w-4 animate-spin" /> : (<><Fingerprint className="mr-2 h-4 w-4" /> Verify and open console</>)}
      </Button>
      {NotSupported}
      <p className="mt-3 text-center text-[11px] text-[#94a3b8]">
        {state.attemptsLeft} attempt{state.attemptsLeft === 1 ? "" : "s"} left before this network is blocked.
      </p>
      {CodeFallback}
    </Shell>
  );
}
