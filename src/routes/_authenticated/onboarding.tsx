import { useQueryClient } from "@tanstack/react-query";
import { recordOnboarding } from "@/lib/onboarding";
import { safeAppPath } from "@/lib/app-subdomain";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { completeOnboarding } from "@/lib/security.functions";
import { getBwTheme, applyBwTheme, type BwTheme } from "@/lib/theme";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WarpLogo } from "@/components/WarpLogo";

export const Route = createFileRoute("/_authenticated/onboarding")({
  validateSearch: (search: Record<string, unknown>) => ({
    ...(typeof search.redirect === "string" ? { redirect: safeAppPath(search.redirect) } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Welcome to Black Whole — set up your account" },
      { name: "description", content: "Tell us a little about you before you start building." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Onboarding,
});

function Onboarding() {
  const navigate = useNavigate();
  const { user } = Route.useRouteContext();
  const { redirect } = Route.useSearch();
  const client = useQueryClient();
  const submitting = useRef(false);
  const save = useServerFn(completeOnboarding);
  const [displayName, setDisplayName] = useState("");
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
    address.trim().length >= 2 &&
    city.trim().length >= 2;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await save({
        signal: controller.signal,
        data: {
          displayName: displayName.trim(),
          age: ageNum,
          address: address.trim(),
          city: city.trim(),
        },
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      applyBwTheme(theme);
      await recordOnboarding(client, user.id);
      await navigate({ href: safeAppPath(redirect), replace: true });
    } catch {
      toast.error("Couldn’t finish setup. Your answers are still here. Please try again.");
    } finally {
      clearTimeout(timeout);
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-none border border-border bg-card p-7 text-card-foreground shadow-sm"
      >
        <WarpLogo size={40} />
        <h1 className="mt-4 text-xl font-semibold">Welcome to Black Whole</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Four quick details — we only ask once.
        </p>

        <label className="mt-6 block text-sm font-medium" htmlFor="displayName">Your name</label>
        <Input
          id="displayName"
          autoComplete="name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="How should we call you?"
          className="mt-1.5"
          maxLength={60}
        />

        <label className="mt-5 block text-sm font-medium" htmlFor="age">Age</label>
        <Input
          id="age"
          autoComplete="off"
          value={age}
          onChange={(e) => setAge(e.target.value.replace(/[^0-9]/g, ""))}
          placeholder="e.g. 24"
          inputMode="numeric"
          className="mt-1.5"
          maxLength={3}
        />

        <label className="mt-5 block text-sm font-medium" htmlFor="address">Address</label>
        <Input
          id="address"
          autoComplete="street-address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Street and area"
          className="mt-1.5"
          maxLength={200}
        />

        <label className="mt-5 block text-sm font-medium" htmlFor="city">City</label>
        <Input
          id="city"
          autoComplete="address-level2"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="Your city"
          className="mt-1.5"
          maxLength={100}
        />

        <label className="mt-5 block text-sm font-medium">Theme</label>
        <p className="mt-1 text-sm text-muted-foreground">
          Black or white, everywhere in the app. You can change it later in
          Settings.
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["black", "white"] as const).map((t) => {
            const selected = theme === t;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setTheme(t);
                  applyBwTheme(t);
                }}
                className={`flex items-center gap-2 rounded-md border px-3 py-2.5 text-sm font-medium ${
                  selected
                    ? "border-foreground bg-accent text-foreground"
                    : "border-border bg-muted text-foreground"
                }`}
              >
                <span
                  aria-hidden
                  className={`h-4 w-4 rounded-full border border-border ${
                    t === "black" ? "bg-black" : "bg-white"
                  }`}
                />
                {t === "black" ? "Black" : "White"}
                {selected && <Check className="ml-auto h-4 w-4" />}
              </button>
            );
          })}
        </div>

        <Button type="submit" className="mt-7 w-full" disabled={!valid || saving}>
          {saving ? <Spinner className="h-4 w-4 animate-spin" /> : "Start building"}
        </Button>
      </form>
    </div>
  );
}
