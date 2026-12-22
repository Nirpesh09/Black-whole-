import { VerifiedTick } from "@/components/identity/verified-tick";
import type { TickTier } from "@/lib/identity";
import { safeHref, safeImageSrc } from "@/lib/html-sanitize";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, Globe, MapPin, Flame, CalendarDays } from "lucide-react";
import { getPublicProfile } from "@/lib/profiles.functions";
import { BadgeMedal, OwnerCrest, tierLabel } from "@/components/rewards/BadgeMedal";

export const Route = createFileRoute("/u/$username")({
  loader: async ({ params }) => {
    const res = await getPublicProfile({ data: { username: params.username } });
    if (!res) throw notFound();
    return res;
  },
  head: ({ loaderData }) => {
    const name = loaderData?.profile.display_name || loaderData?.profile.username || "Creator";
    const title = `${name} — Black Whole creator profile`;
    const description =
      loaderData?.profile.tagline ||
      loaderData?.profile.bio?.slice(0, 150) ||
      `${name} builds websites with Black Whole. See their badges and published sites.`;
    const avatar = loaderData?.profile.avatar_url || "https://blackwhole.online/og-image.jpg";
    const url = `https://blackwhole.online/u/${loaderData?.profile.username ?? ""}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:image", content: avatar },
        { name: "twitter:image", content: avatar },
        { property: "og:url", content: url },
        { property: "og:type", content: "profile" },
        { name: "twitter:card", content: "summary_large_image" },
        // Thin, login-gated user content: noindex so it never counts as
        // low-value pages in the AdSense review.
        { name: "robots", content: "noindex, follow" },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  errorComponent: () => <Fallback message="We couldn't load this profile." />,
  notFoundComponent: () => <Fallback message="This profile doesn't exist or is private." />,
  component: ProfilePage,
});

function Fallback({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 text-center">
      <div>
        <p className="text-lg font-semibold text-foreground">{message}</p>
        <Link to="/people" className="mt-3 inline-block text-sm text-primary underline">
          Browse creators
        </Link>
      </div>
    </div>
  );
}

type ProfileBadge = { key: string; tier: string; name: string };
type ProfileSite = { id: string; slug: string | null; name: string };

function ProfilePage() {
  const { profile, badges, sites } = Route.useLoaderData();
  const isOwner = badges.some((b: ProfileBadge) => b.key === "warp_owner");
  // Gold for the owner, blue for super admins, green for admins.
  const staffTier = (profile as { staff_tier?: string | null }).staff_tier ?? null;
  const identityTick: TickTier | null =
    staffTier === "super_admin" || staffTier === "admin"
      ? staffTier
      : isOwner
        ? "owner"
        : null;
  const joined = new Date(profile.created_at).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
  // Validated once: only http(s) website URLs become links (see below).
  const websiteHref = safeHref(profile.website_url);

  return (
    <div className="min-h-screen bg-background">
      <div
        className="h-44 w-full sm:h-56"
        style={{
          backgroundImage: profile.banner_url
            ? `url(${profile.banner_url})`
            : "linear-gradient(120deg,#EEF2FF,#FDF2F8 45%,#ECFEFF)",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      />

      <div className="mx-auto w-full max-w-5xl px-6">
        <Link
          to="/people"
          className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> All creators
        </Link>

        <div className="-mt-14 flex flex-col gap-4 sm:-mt-16 sm:flex-row sm:items-end">
          <img
            src={
              // Avatar URLs are user-controlled. An <img> src cannot run
              // script (SVG-in-<img> is non-scripting), but only http(s) and
              // base64 image data URIs are accepted here — anything else
              // falls back to the generated avatar instead of being rendered.
              safeImageSrc(profile.avatar_url) ||
              `https://api.dicebear.com/7.x/shapes/svg?seed=${encodeURIComponent(profile.username ?? profile.id)}`
            }
            alt={`${profile.display_name ?? profile.username} avatar`}
            className="h-28 w-28 rounded-3xl border-4 border-background bg-card object-cover shadow-xl"
            loading="lazy"
          />
          <div className="min-w-0 pb-1">
            <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight text-foreground">
              {isOwner && <OwnerCrest size={28} />}
              <span className="truncate">{profile.display_name || profile.username}</span>
              <VerifiedTick tier={identityTick} size={22} />
            </h1>
            {profile.username && (
              <p className="text-sm text-muted-foreground">@{profile.username}</p>
            )}
            {profile.tagline && (
              <p className="mt-1 text-sm font-medium text-foreground/80">{profile.tagline}</p>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
          {profile.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4" /> {profile.location}
            </span>
          )}
          {websiteHref ? (
            <a
              href={websiteHref}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1.5 text-primary hover:underline"
            >
              <Globe className="h-4 w-4" /> Website
            </a>
          ) : profile.website_url ? (
            // Stored website URLs have no scheme validation on write, so a
            // javascript:/data:text/html value could be saved. React 19
            // blocks javascript: hrefs, but data:text/html passes through
            // and opens a spoofable page — so only http(s) links are
            // rendered as links; anything else shows as plain text.
            <span className="inline-flex items-center gap-1.5 text-primary">
              <Globe className="h-4 w-4" /> Website
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <Flame className="h-4 w-4" /> {profile.activity_streak}-day streak
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4" /> Joined {joined}
          </span>
        </div>

        {profile.bio && (
          <p className="mt-6 max-w-2xl whitespace-pre-line text-[15px] leading-relaxed text-foreground/85">
            {profile.bio}
          </p>
        )}

        <section className="mt-10">
          <h2 className="text-lg font-semibold text-foreground">Badges</h2>
          {badges.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No badges earned yet.</p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {badges.map((b: ProfileBadge) => (
                <div
                  key={b.key}
                  className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card p-4 text-center"
                >
                  <BadgeMedal badgeKey={b.key} tier={b.tier} size={64} />
                  <span className="text-sm font-semibold text-foreground">{b.name}</span>
                  <span className="text-xs text-muted-foreground">{tierLabel(b.tier)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="mt-10 pb-16">
          <h2 className="text-lg font-semibold text-foreground">Published sites</h2>
          {sites.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Nothing published yet.</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {sites.map((s: ProfileSite) => (
                <a
                  key={s.id}
                  href={s.slug ? `/p/${s.slug}` : "#"}
                  className="rounded-2xl border border-border bg-card p-4 transition-shadow hover:shadow-md"
                >
                  <p className="font-semibold text-foreground">{s.name}</p>
                </a>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
