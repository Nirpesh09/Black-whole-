// Usage pricing — pure, dependency-free, testable.
//
// Split out of usage-meter.server.ts so the money rules can be read, tested
// and imported without touching a Supabase client. The server module owns the
// charging; this file owns only "what should this cost".
export type PromptTier = "micro" | "standard" | "heavy" | "deep";

export type MeterSteps = {
  filesWritten?: number;
  filesPatched?: number;
  commandsRun?: number;
  packagesInstalled?: number;
  verifyPasses?: number;
  repairPasses?: number;
  continuationRounds?: number;
  nudges?: number;
  screenshots?: number;
  researchCalls?: number;
};

type TierShape = {
  /** Multiplier applied to the whole step bill. */
  weight: number;
  /** Hard ceiling for one run, before the plan cap. */
  ceiling: number;
  label: string;
};

const TIERS: Record<PromptTier, TierShape> = {
  micro: { weight: 0.5, ceiling: 8, label: "Small tweak" },
  standard: { weight: 1, ceiling: 20, label: "Standard build" },
  heavy: { weight: 1.6, ceiling: 45, label: "Large build" },
  deep: { weight: 2.2, ceiling: 90, label: "Deep engineering" },
};

/** Units per observed step. A file write is cheap, a repair pass is not. */
const STEP_WEIGHTS: Record<keyof MeterSteps, number> = {
  filesWritten: 1,
  filesPatched: 0.6,
  commandsRun: 1.2,
  packagesInstalled: 2,
  verifyPasses: 3,
  repairPasses: 6,
  continuationRounds: 5,
  nudges: 2,
  screenshots: 1.5,
  researchCalls: 1.5,
};

/** Plan ceilings on metered usage per run (the reserve price is separate). */
const PLAN_CEILING: Record<string, number> = {
  free: 12,
  pro: 40,
  premium: 80,
};

const HEAVY_SIGNALS = [
  "dashboard", "admin panel", "authentication", "auth", "login", "signup",
  "payment", "stripe", "subscription", "checkout", "database", "supabase",
  "api", "integration", "webhook", "realtime", "chat", "upload", "storage",
  "multi-page", "multi page", "crm", "booking", "marketplace", "saas",
];

const DEEP_SIGNALS = [
  "clone", "production", "scale", "migrate", "refactor", "entire app",
  "full stack", "fullstack", "everything", "end to end", "enterprise",
  "game engine", "3d", "physics", "multiplayer", "machine learning", "ai model",
];

const MICRO_SIGNALS = [
  "change the color", "rename", "typo", "fix the text", "swap the image",
  "small change", "tweak", "one word", "padding", "font size", "button text",
];

/** Read the prompt and decide how demanding the work behind it is. */
export function classifyPromptComplexity(prompt: string): {
  tier: PromptTier;
  weight: number;
  reason: string;
} {
  const text = (prompt ?? "").toLowerCase();
  const words = text.trim().split(/\s+/).filter(Boolean).length;

  let score = 0;
  const hits: string[] = [];

  for (const signal of HEAVY_SIGNALS) {
    if (text.includes(signal)) {
      score += 1;
      hits.push(signal);
    }
  }
  for (const signal of DEEP_SIGNALS) {
    if (text.includes(signal)) {
      score += 2;
      hits.push(signal);
    }
  }
  for (const signal of MICRO_SIGNALS) {
    if (text.includes(signal)) score -= 1;
  }

  // Length is a real signal: a one-line edit and a spec both arrive by prompt.
  if (words > 40) score += 1;
  if (words > 120) score += 2;
  if (words > 300) score += 2;
  if (words < 8) score -= 1;

  let tier: PromptTier = "standard";
  if (score <= -1) tier = "micro";
  else if (score >= 6) tier = "deep";
  else if (score >= 3) tier = "heavy";

  const shape = TIERS[tier];
  const reason = hits.length
    ? `${shape.label}: ${[...new Set(hits)].slice(0, 4).join(", ")}`
    : shape.label;
  return { tier, weight: shape.weight, reason };
}

/** Price the observed steps for one run. Pure, so it is testable. */
export function priceSteps(
  steps: MeterSteps,
  tier: PromptTier,
  plan: string,
): { units: number; raw: number; breakdown: Record<string, number> } {
  const breakdown: Record<string, number> = {};
  let raw = 0;
  for (const [key, weight] of Object.entries(STEP_WEIGHTS) as [
    keyof MeterSteps,
    number,
  ][]) {
    const count = Math.max(0, Math.round(Number(steps[key] ?? 0)));
    if (count === 0) continue;
    const cost = count * weight;
    breakdown[key] = Number(cost.toFixed(2));
    raw += cost;
  }

  const shaped = raw * TIERS[tier].weight;
  const ceiling = Math.min(
    TIERS[tier].ceiling,
    PLAN_CEILING[plan] ?? PLAN_CEILING.free,
  );
  return { units: Math.max(0, Math.min(Math.round(shaped), ceiling)), raw: shaped, breakdown };
}

