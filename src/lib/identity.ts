// Identity — pure rules for who a person is and how they are marked.
//
// Kept dependency-free so the chat bubbles, the profile page and the server
// all agree on the same three tiers. The server resolves the tier; everything
// else just renders it.

export type TickTier = "owner" | "super_admin" | "admin";

export const TICK_LABEL: Record<TickTier, string> = {
  owner: "Owner, verified",
  super_admin: "Super admin, verified",
  admin: "Admin, verified",
};

/** Provider name as the UI should say it. */
export const PROVIDER_LABEL: Record<string, string> = {
  google: "Google",
  github: "GitHub",
  email: "Email",
  linkedin: "LinkedIn",
};

export const PLAN_LABEL: Record<string, string> = {
  free: "Free",
  pro: "Pro",
  premium: "Premium",
  ultra: "Ultra",
};

export type Identity = {
  displayName: string;
  avatarUrl: string | null;
  plan: string;
  planLabel: string;
  provider: string | null;
  providerLabel: string | null;
  tier: TickTier | null;
  initials: string;
  /** Stable hue so a person's fallback avatar is the same everywhere. */
  hue: number;
};

export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "B";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function hueFor(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return h;
}

export type RawIdentity = {
  display_name?: string | null;
  username?: string | null;
  avatar_url?: string | null;
  plan?: string | null;
  provider?: string | null;
  tick?: string | null;
};

/** Normalise whatever the server sent into one renderable shape. */
export function toIdentity(raw: RawIdentity | null | undefined, userId = ""): Identity {
  const displayName =
    (raw?.display_name && raw.display_name.trim()) ||
    (raw?.username && raw.username.trim()) ||
    "Builder";
  const plan = raw?.plan ?? "free";
  const provider = raw?.provider ?? null;
  const tier =
    raw?.tick === "owner" || raw?.tick === "super_admin" || raw?.tick === "admin"
      ? (raw.tick as TickTier)
      : null;
  return {
    displayName,
    avatarUrl: raw?.avatar_url ?? null,
    plan,
    planLabel: PLAN_LABEL[plan] ?? plan,
    provider,
    providerLabel: provider ? (PROVIDER_LABEL[provider] ?? provider) : null,
    tier,
    initials: initialsFor(displayName),
    hue: hueFor(userId || displayName),
  };
}
