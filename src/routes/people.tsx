import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Search, Flame } from "lucide-react";
import { searchProfiles } from "@/lib/profiles.functions";
import { BadgeMedal, OwnerCrest } from "@/components/rewards/BadgeMedal";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/people")({
  head: () => ({
    meta: [
      { title: "Creators on Black Whole — find builders and their badges" },
      {
        name: "description",
        content:
          "Search Black Whole creators, see the badges they've earned from real activity and explore the sites they've published.",
      },
      { property: "og:title", content: "Creators on Black Whole" },
      {
        property: "og:description",
        content: "Search Black Whole creators, their badges and their published sites.",
      },
      { property: "og:image", content: "https://blackwhole.online/og-image.jpg" },
      { name: "twitter:image", content: "https://blackwhole.online/og-image.jpg" },
      { property: "og:url", content: "https://blackwhole.online/people" },
      { property: "og:type", content: "website" },
      // Utility search UI with no server-rendered content: keep it out of the
      // index so AdSense review does not read it as thin content.
      { name: "robots", content: "noindex, follow" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/people" }],
  }),
  component: PeoplePage,
});

function PeoplePage() {
  const [q, setQ] = useState("");
  const debounced = useDebounced(q, 250);

  const { data, isLoading } = useQuery({
    queryKey: ["profiles-search", debounced],
    queryFn: () => searchProfiles({ data: { q: debounced } }),
  });

  const people = data ?? [];

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <Link
          to="/" onClick={(e) => { if (typeof window !== 'undefined' && window.history.length > 1) { e.preventDefault(); window.history.back(); } }}
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>

        <h1 className="text-3xl font-bold tracking-tight text-foreground">Creators</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Find people building on Black Whole — badges are earned from real activity.
        </p>

        <div className="relative mt-6">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name, @username or tagline"
            className="h-12 rounded-2xl pl-10 text-base"
            aria-label="Search creators"
          />
        </div>

        {isLoading ? (
          <p className="mt-8 text-sm text-muted-foreground">Searching…</p>
        ) : people.length === 0 ? (
          <div className="mt-8 space-y-2 text-sm text-muted-foreground">
            <p>No creators found yet.</p>
            <p>
              This page lists Black Whole builders who have chosen to be discoverable, with the
              badges they earned from real platform activity and links to the sites they published.
              It fills up as accounts opt in, so an empty result here does not mean the search is
              broken.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {people.map((p) => {
              const isOwner = p.badges.some((b) => b.key === "warp_owner");
              return (
                <Link
                  key={p.id}
                  to="/u/$username"
                  params={{ username: p.username ?? p.id }}
                  className="group flex gap-4 rounded-2xl border border-border bg-card p-4 transition-shadow hover:shadow-lg"
                >
                  <img
                    src={
                      p.avatar_url ||
                      `https://api.dicebear.com/7.x/shapes/svg?seed=${encodeURIComponent(p.username ?? p.id)}`
                    }
                    alt={`${p.display_name ?? p.username} avatar`}
                    className="h-14 w-14 shrink-0 rounded-2xl object-cover"
                    loading="lazy"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 font-semibold text-foreground">
                      {isOwner && <OwnerCrest size={20} />}
                      <span className="truncate">{p.display_name || p.username}</span>
                    </p>
                    {p.username && (
                      <p className="truncate text-xs text-muted-foreground">@{p.username}</p>
                    )}
                    {p.tagline && (
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.tagline}</p>
                    )}
                    <div className="mt-2 flex items-center gap-1">
                      {p.badges.slice(0, 5).map((b) => (
                        <BadgeMedal badgeKey={b.key} key={b.key} tier={b.tier} size={22} animated={false} />
                      ))}
                      <span className="ml-2 inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Flame className="h-3.5 w-3.5" /> {p.activity_streak}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function useDebounced(value: string, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
