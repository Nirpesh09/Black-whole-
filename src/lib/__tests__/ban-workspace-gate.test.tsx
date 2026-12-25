// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
const m = vi.hoisted(() => ({
  access: vi.fn(),
  profile: vi.fn(),
  session: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  redirect: (opts: unknown) => ({ redirect: opts }),
  Outlet: () => null,
  useRouterState: vi.fn(),
}));
vi.mock("@/components/rewards/BadgeUnlockWatcher", () => ({ BadgeUnlockWatcher: () => null }));
vi.mock("@/components/admin/StaffPortalGuard", () => ({ StaffPortalGuard: () => null }));
vi.mock("@/lib/watcher.functions", () => ({ checkBanStatus: m.access }));
vi.mock("@/integrations/supabase/client", () => ({
  supabaseConfigReady: Promise.resolve(),
  supabase: { auth: { getSession: m.session }, from: m.profile },
}));
import { Route } from "@/routes/_authenticated/route";
const beforeLoad = Route.options.beforeLoad as unknown as (opts: {
  location: { pathname: string };
}) => Promise<unknown>;
const ErrorScreen = Route.options.errorComponent as unknown as React.ComponentType<{
  error: Error;
  reset: () => void;
}>;
beforeEach(() => {
  vi.clearAllMocks();
  m.session.mockResolvedValue({
    data: { session: { user: { id: "owner-synthetic" }, access_token: "synthetic" } },
    error: null,
  });
  m.profile.mockReturnValue({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({ data: { onboarding_completed_at: "2026-01-01" } }),
      }),
    }),
  });
});
describe("restoring an existing workspace cannot bypass account restriction", () => {
  it("blocks before loading profile or mounting protected workspace", async () => {
    m.access.mockResolvedValue({ banned: true, userId: "owner-synthetic" });
    await expect(beforeLoad({ location: { pathname: "/workspace/example" } })).rejects.toThrow(
      "BW_ACCESS_RESTRICTED",
    );
    expect(m.profile).not.toHaveBeenCalled();
    const screen = render(
      <ErrorScreen error={new Error("BW_ACCESS_RESTRICTED")} reset={() => {}} />,
    );
    expect(screen.getByText("Access Restricted")).toBeTruthy();
  });
  it("fails closed if authorization is absent or different", async () => {
    for (const userId of [null, "other-account"]) {
      m.access.mockResolvedValue({ banned: false, userId });
      await expect(beforeLoad({ location: { pathname: "/workspace/example" } })).rejects.toThrow(
        "Could not verify account access",
      );
    }
    expect(m.profile).not.toHaveBeenCalled();
  });
  it("restores only after access verified for exact session identity", async () => {
    m.access.mockResolvedValue({ banned: false, userId: "owner-synthetic" });
    await expect(beforeLoad({ location: { pathname: "/workspace/example" } })).resolves.toEqual({
      user: { id: "owner-synthetic" },
    });
    expect(m.profile).toHaveBeenCalled();
  });
});
