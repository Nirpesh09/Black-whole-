import { describe, expect, it, vi } from "vitest";

// Publishing badges must count the server-only publish record, not the
// `published` flag a project owner can set directly.
const state: { log: { project_id: string }[] | null; logError: boolean; inIds: string[] } = {
  log: [],
  logError: false,
  inIds: [],
};

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (table: string) => {
      if (table === "site_publish_log") {
        return {
          select: () => ({
            eq: async () =>
              state.logError
                ? { data: null, error: { message: "missing" } }
                : { data: state.log, error: null },
          }),
        };
      }
      const chain = {
        select: () => chain,
        eq: () => chain,
        in: async (_col: string, ids: string[]) => {
          state.inIds = ids;
          return { count: ids.length, error: null };
        },
      };
      return chain;
    },
  },
}));

import { countRecordedPublishes } from "../publish-log.server";

describe("publishing badge count", () => {
  it("is zero when nothing went through a real publish", async () => {
    state.log = [];
    state.logError = false;
    expect(await countRecordedPublishes("u1")).toBe(0);
  });

  it("counts only recorded projects, each once", async () => {
    state.log = [{ project_id: "a" }, { project_id: "a" }, { project_id: "b" }];
    expect(await countRecordedPublishes("u1")).toBe(2);
    expect(state.inIds).toEqual(["a", "b"]);
  });

  it("reports unavailable when the record cannot be read", async () => {
    state.logError = true;
    expect(await countRecordedPublishes("u1")).toBeNull();
  });
});
