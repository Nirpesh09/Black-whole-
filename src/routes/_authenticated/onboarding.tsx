import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  AppWindow,
  Check,
  PanelsTopLeft,
  Smartphone,
  Moon,
  Sun,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { completeOnboarding } from "@/lib/security.functions";
import { getBwTheme, applyBwTheme, type BwTheme } from "@/lib/theme";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WarpWordmark } from "@/components/WarpLogo";
import "./onboarding.css";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({
    meta: [
      { title: "Welcome to Black Whole — set up your account" },
      { name: "description", content: "Tell us a little about you before you start building." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Onboarding,
});

const formats = [
  { id: "web", label: "Web app", icon: AppWindow },
  { id: "landing", label: "Landing page", icon: PanelsTopLeft },
  { id: "mobile", label: "Mobile app", icon: Smartphone },
];

function Onboarding() {
  const { user } = Route.useRouteContext();
  const [format, setFormat] = useState("web");
  const [step, setStep] = useState(0);
  const navigate = useNavigate();
  const save = useServerFn(completeOnboarding);
  const [displayName, setDisplayName] = useState(() => {
    const name = user.user_metadata?.full_name ?? user.user_metadata?.display_name;
    return typeof name === "string" ? name.slice(0, 60) : "";
  });
  const [age, setAge] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [theme, setTheme] = useState<BwTheme>(() => getBwTheme());
  const [saving, setSaving] = useState(false);

  const ageNum = Number(age);
  const valid =
    displayName.trim().length >= 2 &&
    Number.isInteger(ageNum) &&
    ageNum >= 1 &&
    ageNum <= 120 &&
    address.trim().length !== 1 &&
    city.trim().length !== 1;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || saving) return;
    if (step === 0) {
      setStep(1);
      return;
    }
    setSaving(true);
    try {
      const res = await save({
        data: {
          displayName: displayName.trim(),
          age: ageNum,
          address: address.trim() || undefined,
          city: city.trim() || undefined,
        },
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      try {
        localStorage.setItem("bw-build-type", format);
      } catch {
        /* Optional on restricted devices. */
      }
      applyBwTheme(theme);
      await navigate({ to: "/dashboard", replace: true });
    } catch {
      toast.error("Could not save your details. Your entries are still here. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="bw-setup">
      <div className="setup-frame">
        <section className="setup-stage" aria-label="Workspace preview">
          <WarpWordmark size={32} />
          <div className="setup-scene" aria-hidden="true">
            <div className="setup-orbit" />
            <div className="setup-orbit orbit-two" />
            <div className="setup-float">
              <div key={format} className={"setup-window " + format + " " + theme}>
                <div className="setup-chrome">
                  <i />
                  <i />
                  <i />
                </div>
                <div className="setup-illustration">
                  <div className="setup-sun" />
                  <div className="setup-ridge" />
                  <div className="setup-ridge near" />
                  <b>{displayName.trim() || "Your studio"}</b>
                </div>
                <div className="setup-lines">
                  <i />
                  <i />
                  <i />
                </div>
              </div>
            </div>
          </div>
          <div className="setup-caption">
            <span>BLACK WHOLE STUDIO</span>
            <p>
              Your first idea
              <br />
              starts here.
            </p>
          </div>
        </section>
        <form onSubmit={submit} className="setup-form">
          <div className="mb-8 flex items-center gap-4 text-xs text-muted-foreground">
            <span>Step {step + 1} of 2</span>
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-foreground motion-safe:transition-all"
                style={{ width: step ? "100%" : "50%" }}
              />
            </div>
          </div>
          <div key={step} className="setup-step">
            <h1 aria-live="polite">{step ? "Make it yours." : "Welcome to Black Whole"}</h1>
            {!step ? (
              <>
                <p className="mb-7 mt-3 text-sm text-muted-foreground">
                  Set up your builder profile. You can edit your name later.
                </p>
                <label className="block text-sm font-medium">
                  Your name
                  <Input
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="What should we call you?"
                    className="mt-2 h-12"
                    autoComplete="name"
                    minLength={2}
                    maxLength={60}
                  />
                </label>
                <label className="mt-5 block text-sm font-medium">
                  Age
                  <Input
                    required
                    value={age}
                    onChange={(e) => setAge(e.target.value.replace(/[^0-9]/g, ""))}
                    inputMode="numeric"
                    placeholder="In years"
                    className="mt-2 h-12"
                    maxLength={3}
                  />
                </label>
                {age && (ageNum < 1 || ageNum > 120) && (
                  <p role="alert" className="mt-2 text-sm text-destructive">
                    Enter an age between 1 and 120.
                  </p>
                )}
                <details
                  className="mt-5 text-sm"
                  open={address.trim().length === 1 || city.trim().length === 1 || undefined}
                >
                  <summary className="cursor-pointer text-muted-foreground">
                    Location (optional)
                  </summary>
                  <label className="mt-4 block">
                    City
                    <Input
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1.5"
                      autoComplete="address-level2"
                      minLength={2}
                      maxLength={100}
                    />
                  </label>
                  <label className="mt-3 block">
                    Street and area
                    <Input
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="mt-1.5"
                      autoComplete="street-address"
                      minLength={2}
                      maxLength={200}
                    />
                  </label>
                </details>
              </>
            ) : (
              <>
                <p className="mb-7 mt-3 text-sm text-muted-foreground">
                  Choose a starting point. You can change it in the dashboard.
                </p>
                <fieldset>
                  <legend className="mb-2 text-sm font-medium">What will you build first?</legend>
                  {formats.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={format === id}
                      onClick={() => setFormat(id)}
                      className="setup-choice mb-2 w-full"
                    >
                      <Icon size={18} />
                      {label}
                      {format === id && <Check size={16} className="ml-auto" />}
                    </button>
                  ))}
                </fieldset>
                <fieldset className="mt-5">
                  <legend className="mb-2 text-sm font-medium">Appearance</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {(["black", "white"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        className="setup-choice"
                        aria-pressed={theme === t}
                        onClick={() => setTheme(t)}
                      >
                        {t === "black" ? <Moon size={16} /> : <Sun size={16} />}
                        {t === "black" ? "Dark" : "Light"}
                        {theme === t && <Check size={16} className="ml-auto" />}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </>
            )}
          </div>
          <div className="mt-8 flex gap-3">
            {!!step && (
              <Button
                variant="outline"
                className="h-12"
                type="button"
                disabled={saving}
                onClick={() => setStep(0)}
                aria-label="Back"
              >
                <ArrowLeft />
              </Button>
            )}
            <Button className="h-12 flex-1" type="submit" disabled={!valid || saving}>
              {saving ? (
                <>
                  <Spinner />
                  Saving…
                </>
              ) : (
                <>
                  {step ? "Open dashboard" : "Continue"}
                  <ArrowRight size={16} />
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </main>
  );
}
