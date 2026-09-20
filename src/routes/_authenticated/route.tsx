import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getCurrentUser } from "@/lib/local-auth";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const user = getCurrentUser();
    if (!user) {
      throw redirect({
        to: "/auth",
        search: { redirect: location.pathname === "/" ? "/dashboard" : location.pathname },
      });
    }
    return { user };
  },
  component: () => <Outlet />,
});
