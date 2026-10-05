import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";
import { getMyPublicProfile, updateMyPublicProfile } from "@/lib/profiles.functions";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Your public profile — Black Whole" },
      {
        name: "description",
        content:
          "Set your Black Whole username, banner, bio and links so other creators can find you and see your badges.",
      },
      { property: "og:title", content: "Your public profile — Black Whole" },
      {
        property: "og:description",
        content: "Customise the public creator profile people see on Black Whole.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProfileEditor,
});

type Form = {
  username: string;
  display_name: string;
  tagline: string;
  bio: string;
  banner_url: string;
  avatar_url: string;
  location: string;
  website_url: string;
  is_public: boolean;
};

const EMPTY: Form = {
  username: "",
  display_name: "",
  tagline: "",
  bio: "",
  banner_url: "",
  avatar_url: "",
  location: "",
  website_url: "",
  is_public: true,
};

function ProfileEditor() {
  const load = useServerFn(getMyPublicProfile);
  const save = useServerFn(updateMyPublicProfile);
  const { data } = useQuery({ queryKey: ["my-public-profile"], queryFn: () => load() });
  const [form, setForm] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data) return;
    const d = data as Partial<Form>;
    setForm({
      username: d.username ?? "",
      display_name: d.display_name ?? "",
      tagline: d.tagline ?? "",
      bio: d.bio ?? "",
      banner_url: d.banner_url ?? "",
      avatar_url: d.avatar_url ?? "",
      location: d.location ?? "",
      website_url: d.website_url ?? "",
      is_public: d.is_public ?? true,
    });
  }, [data]);

  const set = (k: keyof Form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  async function onSave() {
    setSaving(true);
    try {
      await save({ data: form });
      toast.success("Profile updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save profile");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-2xl px-6 py-10">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>

        <div className="flex items-center justify-between gap-4">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Public profile</h1>
          {form.username && (
            <Link
              to="/u/$username"
              params={{ username: form.username }}
              className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
            >
              View <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          This is what other creators see at blackwhole.online/u/your-username.
        </p>

        <div className="mt-8 space-y-5">
          <Field label="Username" hint="3-24 letters, numbers or underscore">
            <Input
              value={form.username}
              onChange={(e) => set("username", e.target.value)}
              placeholder="nirpesh"
            />
          </Field>
          <Field label="Display name">
            <Input
              value={form.display_name}
              onChange={(e) => set("display_name", e.target.value)}
              placeholder="Nirpesh"
            />
          </Field>
          <Field label="Tagline">
            <Input
              value={form.tagline}
              onChange={(e) => set("tagline", e.target.value)}
              placeholder="Shipping AI websites in minutes"
            />
          </Field>
          <Field label="Bio">
            <textarea
              value={form.bio}
              onChange={(e) => set("bio", e.target.value)}
              rows={4}
              className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="Tell people what you build."
            />
          </Field>
          <Field label="Banner image URL">
            <Input
              value={form.banner_url}
              onChange={(e) => set("banner_url", e.target.value)}
              placeholder="https://…"
            />
          </Field>
          <Field label="Avatar image URL">
            <Input
              value={form.avatar_url}
              onChange={(e) => set("avatar_url", e.target.value)}
              placeholder="https://…"
            />
          </Field>
          <Field label="Location">
            <Input
              value={form.location}
              onChange={(e) => set("location", e.target.value)}
              placeholder="India"
            />
          </Field>
          <Field label="Website">
            <Input
              value={form.website_url}
              onChange={(e) => set("website_url", e.target.value)}
              placeholder="https://…"
            />
          </Field>

          <label className="flex items-center gap-3 rounded-xl border border-border bg-card p-4">
            <input
              type="checkbox"
              checked={form.is_public}
              onChange={(e) => set("is_public", e.target.checked)}
              className="h-4 w-4"
            />
            <span className="text-sm text-foreground">
              Show my profile in the public creator directory
            </span>
          </label>

          <button
            onClick={onSave}
            disabled={saving}
            className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save profile"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-sm font-medium text-foreground">{label}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </div>
  );
}
