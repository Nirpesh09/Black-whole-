import { expect, it } from "vitest";
import { fileAction, projectPaths } from "../workspace-steps";

it("summarizes a file tool without sending source code into the background timeline", () => {
  expect(fileAction("write_file", { path: "src/item.tsx", content: "private" }, false)).toBe(
    "Writing src/item.tsx",
  );
  expect(fileAction("read_file", { path: "src/item.tsx", content: "private" }, true)).toBe(
    "Read src/item.tsx",
  );
  expect(
    fileAction(
      "apply_patch",
      {
        edits: [
          { path: "index.html", replace: "private" },
          { path: "index.html" },
          { path: "cart.js" },
        ],
      },
      false,
    ),
  ).toBe("Editing 2 files — index.html, cart.js");
  expect(
    fileAction(
      "build_website",
      { files: [{ path: "unchanged.js" }], diffs: [{ path: "cart.js" }] },
      true,
    ),
  ).toBe("Changed cart.js");
  expect(
    fileAction("apply_patch", { applied: false, diffs: [{ path: "cart.js" }] }, true),
  ).toBeUndefined();
  expect(fileAction("run_command", { path: "foo" }, false)).toBeUndefined();
  expect(
    projectPaths({
      files: [
        "https://example.test?token=x",
        "/etc/a",
        "../a",
        "bad\nline",
        "src/views/[item].tsx",
      ],
    }),
  ).toEqual(["src/views/[item].tsx"]);
});
