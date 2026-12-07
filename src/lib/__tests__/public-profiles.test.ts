import { describe, expect, it, vi } from "vitest";
import { runPublicProfileQuery } from "@/lib/profiles.functions";

type QueryResult = {
  data: unknown[] | null;
  error: { code?: string; message?: string } | null;
};

type MockBuilder = PromiseLike<QueryResult> & {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
};

function makeQuery(result: QueryResult): MockBuilder {
  const promise = Promise.resolve(result);
  const builder = promise as unknown as MockBuilder;
  Object.assign(promise, {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
  });
  return builder;
}

function makeClient(view: MockBuilder, table?: MockBuilder) {
  return {
    from: vi.fn((relation: string) =>
      relation === "public_profiles" ? view : table,
    ),
  } as never;
}

describe("public profile reads", () => {
  it("does not filter on is_public when reading the already-public view", async () => {
    const view = makeQuery({ data: [{ id: "creator-1" }], error: null });

    const rows = await runPublicProfileQuery(makeClient(view), (rel) =>
      rel.select("id, username"),
    );

    expect(rows).toEqual([{ id: "creator-1" }]);
    expect(view.eq).not.toHaveBeenCalled();
  });

  it("requires is_public on the legacy base-table fallback", async () => {
    const view = makeQuery({
      data: null,
      error: { code: "PGRST205", message: "public_profiles is missing from the schema cache" },
    });
    const table = makeQuery({ data: [{ id: "creator-2" }], error: null });

    const rows = await runPublicProfileQuery(makeClient(view, table), (rel) =>
      rel.select("id, username"),
    );

    expect(rows).toEqual([{ id: "creator-2" }]);
    expect(view.eq).not.toHaveBeenCalled();
    expect(table.eq).toHaveBeenCalledWith("is_public", true);
  });
});
