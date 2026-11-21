import { strict as assert } from "node:assert";
import { runTeamReviews, TEAM_SPECIALISTS, type TeamReview } from "./normal-agent-team.ts";

const events: TeamReview[] = [];
const releases = new Map<string, (report: string) => void>();

const batch = runTeamReviews(
  async ({ id }) => {
    if (id === "experience") throw new Error("Provider unavailable");
    return new Promise((resolve) => releases.set(id, resolve));
  },
  (event) => events.push(event),
);

assert.deepEqual(
  events.map((event) => event.status),
  ["running", "running", "running"],
);
releases.get("verification")?.("  Check keyboard navigation.  ");
releases.get("implementation")?.(" ");
const reviews = await batch;
assert.deepEqual(
  reviews.map((review) => review.id),
  TEAM_SPECIALISTS.map(({ id }) => id),
);
assert.deepEqual(
  reviews.map((review) => review.status),
  ["error", "error", "done"],
);
assert.equal(reviews[2].detail, "Check keyboard navigation.");
assert.equal(events.length, 6);
console.log("Agent Team checks passed");
