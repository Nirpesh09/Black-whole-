import { beforeEach, describe, expect, it, vi } from "vitest";

// Regression tests for the 2026-12-08 round-4 live measurement: every
// request for a published site — every page AND every asset — took
// 1.5–5.7 s TTFB, with repeat requests to the same URL no faster. The
// cause was in site-platform.server.ts: resolveSite + loadSite ran 4
// sequential Supabase round-trips per request (slug lookup, the same
// project row again, project_configs, the full site_files tree) and
// nothing was cached anywhere — while the browser cannot cache the HTML
// either (the edge answers Cache-Control: no-cache). The nav shim's fetch
// therefore paid the full round-trip on every first click, and on a slow
// origin a share of those fetches die and fall back to a full page load.
// These tests pin the fix: the site record is cached in memory (60 s
// TTL), the slug → id mapping is cached, and the cold path no longer
// selects the same project row twice.

type Row = Record<string, unknown>;

const PROJECT_ROW: Row = {
  id: "proj-1",
  name: "TutorSphere",
  slug: "tutorsphere",
  user_id: "u1",
  published: true,
};

const CONFIG_ROWS: Row[] = [{ key: "ACCESS", value: "public", project_id: "proj-1" }];

const FILE_ROWS: Row[] = [
  { path: "/index.html", content: "<html>home</html>", project_id: "proj-1" },
  { path: "/tutors.html", content: "<html>tutors</html>", project_id: "proj-1" },
];

let queryCount = 0;

class FakeQuery {
  private table: string;
  private filters: Array<(row: Row) => boolean> = [];

  constructor(table: string) {
    this.table = table;
  }

  select(): this {
    return this;
  }

  eq(col: string, value: unknown): this {
    this.filters.push((row) => row[col] === value);
    return this;
  }

  ilike(col: string, value: unknown): this {
    const needle = String(value).toLowerCase();
    this.filters.push((row) => String(row[col] ?? "").toLowerCase() === needle);
    return this;
  }

  private rows(): Row[] {
    const all =
      this.table === "projects"
        ? [PROJECT_ROW]
        : this.table === "project_configs"
          ? CONFIG_ROWS
          : this.table === "site_files"
            ? FILE_ROWS
            : [];
    return all.filter((row) => this.filters.every((f) => f(row)));
  }

  async maybeSingle(): Promise<{ data: Row | null }> {
    queryCount += 1;
    return { data: this.rows()[0] ?? null };
  }

  then(
    resolve: (value: { data: Row[] }) => void,
    reject: (reason: unknown) => void,
  ): Promise<{ data: Row[] }> {
    queryCount += 1;
    return Promise.resolve({ data: this.rows() }).then(resolve, reject);
  }
}

const fakeDb = {
  from: (table: string) => new FakeQuery(table),
};

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: fakeDb,
}));

import { clearSiteCache, loadSite, resolveSite } from "../site-platform.server";

describe("site record cache (round-4: 5 s TTFB on every request)", () => {
  beforeEach(() => {
    queryCount = 0;
    clearSiteCache();
  });

  it("loadSite answers the second call from the cache with zero new queries", async () => {
    const first = await loadSite("proj-1");
    expect(first?.slug).toBe("tutorsphere");
    expect(first?.files["/tutors.html"]).toBe("<html>tutors</html>");
    const afterFirst = queryCount;
    // Cold path: project row + configs + site_files = 3 queries.
    expect(afterFirst).toBe(3);

    const second = await loadSite("proj-1");
    expect(second).toBe(first);
    expect(queryCount).toBe(afterFirst);
  });

  it("resolveSite by slug answers the second call with zero new queries", async () => {
    const first = await resolveSite({ slug: "tutorsphere" });
    expect(first?.id).toBe("proj-1");
    const afterFirst = queryCount;
    // Cold path: slug ilike + configs + site_files = 3 queries — the
    // project row is NOT selected twice any more.
    expect(afterFirst).toBe(3);

    const second = await resolveSite({ slug: "tutorsphere" });
    expect(second).toBe(first);
    expect(queryCount).toBe(afterFirst);
  });

  it("the cache expires after the TTL and the next call re-queries", async () => {
    vi.useFakeTimers();
    try {
      const first = await loadSite("proj-1");
      expect(queryCount).toBe(3);
      vi.advanceTimersByTime(61_000);
      const second = await loadSite("proj-1");
      expect(second).not.toBe(first);
      expect(second?.slug).toBe("tutorsphere");
      expect(queryCount).toBe(6);
    } finally {
      vi.useRealTimers();
    }
  });

  it("clearSiteCache forces a fresh load", async () => {
    await loadSite("proj-1");
    expect(queryCount).toBe(3);
    clearSiteCache();
    await loadSite("proj-1");
    expect(queryCount).toBe(6);
  });

  it("an unknown slug resolves to null and is not cached as a hit", async () => {
    expect(await resolveSite({ slug: "no-such-site" })).toBeNull();
    const afterFirst = queryCount;
    expect(await resolveSite({ slug: "no-such-site" })).toBeNull();
    expect(queryCount).toBeGreaterThan(afterFirst);
  });
});
