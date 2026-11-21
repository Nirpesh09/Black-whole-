export const TEAM_SPECIALISTS = [
  {
    id: "implementation",
    label: "Implementation",
    brief:
      "Identify the smallest coherent implementation, likely files, dependencies, and integration points.",
  },
  {
    id: "experience",
    label: "User experience",
    brief:
      "Identify the primary user flow, interaction details, responsive behavior, accessibility, and error states.",
  },
  {
    id: "verification",
    label: "Verification",
    brief:
      "Specify observable acceptance criteria and focused tests the lead can run. Distinguish existing checks from suggested checks.",
  },
] as const;

export type TeamSpecialist = (typeof TEAM_SPECIALISTS)[number];

export type TeamReview = {
  id: TeamSpecialist["id"];
  label: TeamSpecialist["label"];
  status: "running" | "done" | "error";
  detail?: string;
};

export async function runTeamReviews(
  review: (specialist: TeamSpecialist) => Promise<string>,
  publish: (review: TeamReview) => void,
): Promise<TeamReview[]> {
  return Promise.all(
    TEAM_SPECIALISTS.map(async (specialist) => {
      const { id, label } = specialist;
      publish({ id, label, status: "running" });
      let detail = "";
      try {
        detail = (await review(specialist)).trim().slice(0, 1200);
      } catch {
        // Let the lead continue independently when a specialist is unavailable.
      }
      const result: TeamReview = detail
        ? { id, label, status: "done", detail }
        : {
            id,
            label,
            status: "error",
            detail: "No report returned. The lead agent can continue.",
          };
      publish(result);
      return result;
    }),
  );
}
