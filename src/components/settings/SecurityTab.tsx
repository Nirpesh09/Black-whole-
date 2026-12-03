import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ShieldCheck, ShieldAlert, Copy, Fingerprint } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { startRegistration } from "@simplewebauthn/browser";
import {
  listMyBiometrics,
  startBiometricRegistration,
  finishBiometricRegistration,
  removeBiometric,
} from "@/lib/biometric.functions";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PasswordStrength } from "@/components/auth/PasswordStrength";
import {
  changePasswordSecure,
  generateRecoveryCodes,
  countRecoveryCodes,
} from "@/lib/security.functions";

type Factor = { id: string; status: string };

export function SecurityTab() {
  const changePassword = useServerFn(changePasswordSecure);
  const makeCodes = useServerFn(generateRecoveryCodes);
  const codeCount = useServerFn(countRecoveryCodes);

  const [factors, setFactors] = useState<Factor[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [totp, setTotp] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [password, setPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const verified = factors.filter((f) => f.status === "verified");

  async function refresh() {
    try {
      const { data } = await supabase.auth.mfa.listFactors();
      setFactors((data?.totp ?? []).map((f) => ({ id: f.id, status: f.status })));
    } catch {
      // MFA status unavailable — show "not set up" instead of hanging on
      // "Loading…" forever (a rejected listFactors used to leave the
      // section stuck, since setLoading(false) never ran).
      setFactors([]);
    } finally {
      setLoading(false);
    }
    try {
      const c = await codeCount();
      setRemaining(c.remaining);
    } catch {
      setRemaining(null);
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startEnroll() {
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `Black Whole ${new Date().toISOString().slice(0, 10)}`,
    });
    if (error || !data) {
      toast.error(error?.message ?? "Could not start enrolment.");
      return;
    }
    setEnrolling({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function confirmEnroll() {
    if (!enrolling) return;
    const { data: challenge, error: cErr } = await supabase.auth.mfa.challenge({ factorId: enrolling.id });
    if (cErr || !challenge) {
      toast.error("Could not verify the code.");
      return;
    }
    const { error } = await supabase.auth.mfa.verify({
      factorId: enrolling.id,
      challengeId: challenge.id,
      code: totp.trim(),
    });
    if (error) {
      toast.error("That code didn't match. Try the next one.");
      return;
    }
    toast.success("Two-factor authentication is on.");
    setEnrolling(null);
    setTotp("");
    const res = await makeCodes({});
    if (res.ok) setCodes(res.codes);
    void refresh();
  }

  async function removeFactor(id: string) {
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
    if (error) toast.error(error.message);
    else {
      toast.success("Two-factor removed.");
      void refresh();
    }
  }

  async function savePassword() {
    setSavingPassword(true);
    const res = await changePassword({ data: { password } });
    setSavingPassword(false);
    if (!res.ok) toast.error(res.error);
    else {
      toast.success("Password updated.");
      setPassword("");
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-lg font-semibold">Security</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Optional two-factor authentication, biometric devices and password controls. Everything
          here is opt-in — enable only what you want.
        </p>
      </div>

      {/* 2FA */}
      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          {verified.length ? (
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
          ) : (
            <ShieldAlert className="h-5 w-5 text-amber-500" />
          )}
          <h3 className="text-sm font-semibold">
            Authenticator app {verified.length ? "· enabled" : "· not set up"}
          </h3>
        </div>

        {loading && <p className="mt-3 text-sm text-muted-foreground">Loading…</p>}

        {!loading && !verified.length && !enrolling && (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              Optional. Protect your account with a 6-digit code from Google Authenticator,
              1Password or Authy. You can turn it off again at any time.
            </p>
            <Button className="mt-4" onClick={startEnroll}>
              Set up two-factor
            </Button>
          </>
        )}

        {enrolling && (
          <div className="mt-4 space-y-3">
            <img src={enrolling.qr} alt="Two-factor QR code" className="h-44 w-44 rounded-lg border border-border bg-white" />
            <p className="text-xs text-muted-foreground">
              Can't scan? Enter this key manually:{" "}
              <code className="rounded bg-muted px-1 py-0.5">{enrolling.secret}</code>
            </p>
            <div className="flex gap-2">
              <Input
                value={totp}
                onChange={(e) => setTotp(e.target.value)}
                placeholder="123456"
                inputMode="numeric"
                className="max-w-[160px] tracking-[0.25em]"
              />
              <Button onClick={confirmEnroll} disabled={totp.trim().length < 6}>
                Verify
              </Button>
              <Button variant="ghost" onClick={() => setEnrolling(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {!!verified.length && (
          <div className="mt-3 space-y-3">
            <p className="text-sm text-muted-foreground">
              {remaining !== null && `${remaining} unused recovery codes remaining.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={async () => {
                  const res = await makeCodes({});
                  if (res.ok) {
                    setCodes(res.codes);
                    void refresh();
                  } else toast.error(res.error);
                }}
              >
                Regenerate recovery codes
              </Button>
              <Button variant="ghost" onClick={() => removeFactor(verified[0]!.id)}>
                Turn off two-factor
              </Button>
            </div>
          </div>
        )}

        {!!codes.length && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <p className="text-xs font-semibold text-amber-900">
              Save these recovery codes now — they are shown once and each works a single time.
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-xs text-amber-950">
              {codes.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>
            <Button
              size="sm"
              variant="outline"
              className="mt-3"
              onClick={() => {
                void navigator.clipboard.writeText(codes.join("\n"));
                toast.success("Copied.");
              }}
            >
              <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy codes
            </Button>
          </div>
        )}
      </section>

      <BiometricSection />

      {/* Password */}
      <section className="rounded-2xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold">Change password</h3>
        <Input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="New password"
          autoComplete="new-password"
          className="mt-3 max-w-sm"
        />
        <PasswordStrength password={password} />
        <Button className="mt-4" onClick={savePassword} disabled={!password || savingPassword}>
          {savingPassword ? <Spinner className="h-4 w-4 animate-spin" /> : "Update password"}
        </Button>
      </section>
    </div>
  );
}

/** Optional passkey / biometric devices. Admins must have one to open the console. */
function BiometricSection() {
  const listDevices = useServerFn(listMyBiometrics);
  const beginRegister = useServerFn(startBiometricRegistration);
  const completeRegister = useServerFn(finishBiometricRegistration);
  const drop = useServerFn(removeBiometric);
  const [devices, setDevices] = useState<{ id: string; label: string }[]>([]);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const res = await listDevices();
      setDevices(res.devices);
    } catch {
      setDevices([]);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function add() {
    setBusy(true);
    try {
      const { options } = await beginRegister({});
      const attestation = await startRegistration({ optionsJSON: options as never });
      const res = await completeRegister({ data: { response: attestation, label: "This device" } });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success("Biometric device added.");
        void load();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Setup cancelled.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-2">
        <Fingerprint className="h-5 w-5 text-primary" />
        <h3 className="text-sm font-semibold">
          Face / fingerprint {devices.length ? "· enabled" : "· not set up"}
        </h3>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Optional for everyone, and required for the admin console. Uses your device's built-in
        biometric scanner — nothing biometric leaves your device, only a public key is stored.
      </p>
      {!!devices.length && (
        <ul className="mt-3 space-y-2">
          {devices.map((d) => (
            <li key={d.id} className="flex items-center justify-between text-sm">
              <span>{d.label}</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await drop({ data: { id: d.id } });
                  void load();
                }}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button className="mt-4" onClick={add} disabled={busy}>
        {busy ? <Spinner className="h-4 w-4 animate-spin" /> : "Add this device"}
      </Button>
    </section>
  );
}
