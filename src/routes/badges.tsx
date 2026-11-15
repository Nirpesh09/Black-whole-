import { createFileRoute, redirect } from "@tanstack/react-router";

// There is no standalone badges page: the badges system is documented at
// /docs/rewards#badges, so /badges redirects there instead of serving an
// empty shell (a 200 with no content reads as thin content to Google).
export const Route = createFileRoute("/badges")({
  beforeLoad: () => {
    throw redirect({ to: "/docs/rewards", hash: "badges" });
  },
});
