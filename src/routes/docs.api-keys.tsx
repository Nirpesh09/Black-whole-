import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/docs/api-keys")({
  beforeLoad: () => {
    throw redirect({ to: "/docs/secrets" });
  },
});
