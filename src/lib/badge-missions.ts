import type { BadgeRow } from "./rewards.functions";

function mission(
  key: string,
  name: string,
  description: string,
  tier: string,
  requirement_type: string,
  requirement_value: number,
  sort_order: number,
) {
  return {
    key,
    name,
    description,
    tier,
    requirement_type,
    requirement_value,
    sort_order,
    icon_asset: tier,
  };
}

// New keys leave every existing badge ID and award intact.
export const missions = [
  mission(
    "calling_card",
    "Calling Card",
    "Add a username, a photo and a bio to your profile.",
    "bronze",
    "profile_fields",
    3,
    11,
  ),
  mission(
    "studio_trio",
    "Studio Trio",
    "Create three projects in your workspace.",
    "silver",
    "sites_generated",
    3,
    12,
  ),
  mission(
    "first_light",
    "First Light",
    "Publish your first site and keep it live.",
    "silver",
    "clean_publishes",
    1,
    13,
  ),
  mission(
    "three_days",
    "On a Roll",
    "Visit your workspace three days in a row.",
    "bronze",
    "activity_streak",
    3,
    14,
  ),
  mission(
    "full_week",
    "Seven Suns",
    "Visit your workspace seven days in a row.",
    "gold",
    "activity_streak",
    7,
    15,
  ),
  mission(
    "constellation",
    "Constellation",
    "Have three different published sites live at once.",
    "platinum",
    "clean_publishes",
    3,
    16,
  ),
  mission(
    "ten_projects",
    "Tenfold",
    "Create ten projects in your workspace.",
    "gold",
    "sites_generated",
    10,
    17,
  ),
  mission(
    "portfolio_live",
    "In Orbit",
    "Complete your profile and have two sites live.",
    "diamond",
    "live_portfolio",
    3,
    18,
  ),
];

export const descriptions: Record<string, string> = {
  first_build: "Create a project in your workspace.",
  prolific_builder: "Create 25 projects in your workspace.",
  marathon_coder: "Create 100 projects in your workspace.",
  perfectionist: "Have ten different published sites live at once.",
  founder_tier: "Join the first 100 builders or create 500 projects.",
  warp_owner: "The founder of Black Whole.",
  verified_creator: "Verify your email, complete your public profile and publish a site.",
};
type Stats = {
  sites: number;
  publishes: number;
  streak: number;
  founderRank: number;
  isOwner: boolean;
  verified: boolean;
  profileFields: number;
};
export function progressFor(b: Pick<BadgeRow, "requirement_type" | "requirement_value">, s: Stats) {
  const target = b.requirement_value;
  let progress = 0;
  switch (b.requirement_type) {
    case "sites_generated":
      progress = s.sites;
      break;
    case "clean_publishes":
      progress = s.publishes;
      break;
    case "profile_fields":
      progress = s.profileFields;
      break;
    case "live_portfolio":
      progress = Number(s.profileFields === 3) + Math.min(s.publishes, 2);
      break;
    case "activity_streak":
      progress = s.streak;
      break;
    case "founder":
      return s.founderRank <= target
        ? { progress: 1, target: 1 }
        : { progress: Math.min(s.sites, 500), target: 500 };
    case "owner":
      return { progress: Number(s.isOwner), target: 1 };
    case "verified":
      return { progress: Number(s.verified), target: 1 };
  }
  return { progress: Math.min(progress, target), target };
}

export function dailyStreak(last: string | null, previous: number, now: Date) {
  const today = now.toISOString().slice(0, 10);
  const yesterday = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
  return { today, streak: last === today ? previous : last === yesterday ? previous + 1 : 1 };
}
