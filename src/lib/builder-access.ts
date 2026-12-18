type Subscription = {
  plan?: string | null;
  status?: string | null;
  current_period_end?: string | null;
};
const tiers = ["pro", "premium", "ultra"] as const;
function tier(value: unknown) {
  return tiers.find(
    (t) =>
      t ===
      String(value ?? "")
        .toLowerCase()
        .trim(),
  );
}

/** Includes legacy subscriptions with the plan stored in status. */
export function builderPlan(sub: Subscription | null, now = Date.now()) {
  if (!sub) return "free";
  const status = sub.status?.trim().toLowerCase();
  const legacy = tier(status);
  if (!legacy && status !== "active") return "free";
  if (sub.current_period_end != null && !(Date.parse(sub.current_period_end) > now)) return "free";
  return tier(sub.plan) ?? legacy ?? "free";
}
