import { createFileRoute, redirect } from "@tanstack/react-router";

// The admin console moved behind the isolated, unlisted entry point.
export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: () => {
    throw redirect({ to: "/secure-admin-access" });
  },
  component: () => null,
});
