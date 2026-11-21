import assert from "node:assert/strict";
import { loadStudioFiles } from "./studio-files.server";
const rows = Array.from({ length: 240 }, (_, i) => ({
  parts: { project_file: { path: `page-${i}.html`, content: `Page ${i}`, file_set_id: "current" } },
  created_at: "2026-01-01",
}));
rows.unshift({
  ...rows[0],
  parts: { project_file: { ...rows[0].parts.project_file, content: "Edited page" } },
});
function database(failAt?: number, legacy = false) {
  return {
    from(name: string) {
      assert.equal(name, "messages");
      const keys = new Map();
      const q = {
        select: () => q,
        eq: (k: string, v: string) => {
          keys.set(k, v);
          return q;
        },
        not: () => q,
        order: () => q,
        limit: () => q,
        lte: () => q,
        maybeSingle: async () => ({ data: legacy ? null : rows[0] }),
        range: async (start: number, end: number) => {
          assert.equal(keys.get("project_id"), "fixture");
          assert.equal(keys.get("role"), "file");
          assert.equal(keys.get("parts->project_file->>file_set_id"), "current");
          return start === failAt
            ? { error: { message: "read failed" } }
            : { data: rows.slice(start, end + 1) };
        },
      };
      return q;
    },
  } as unknown as Parameters<typeof loadStudioFiles>[0];
}
const files = await loadStudioFiles(database(), "fixture");
assert.equal(files?.length, 240);
assert.equal(files?.[0].content, "Edited page");
assert.equal(files?.at(-1)?.path, "page-239.html");
assert.equal(await loadStudioFiles(database(undefined, true), "fixture"), null);
await assert.rejects(loadStudioFiles(database(100), "fixture"), /load all project files/);
