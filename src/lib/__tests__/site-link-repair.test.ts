import { describe, expect, it } from "vitest";
import { repairSiteLinks, verifySiteLinks } from "../site-platform.server";

describe("repairSiteLinks", () => {
  it("points a missing page at its matching section, else home", () => {
    const files = {
      "/index.html": '<a href="product.html">P</a><a href="team.html">T</a><section id="product"></section>',
    };
    const { files: out } = repairSiteLinks(files);
    expect(out["/index.html"]).toContain('href="/#product"');
    expect(out["/index.html"]).toContain('href="/"');
    expect(verifySiteLinks(out).filter((i) => i.reason.includes("page that does not exist"))).toEqual([]);
  });
});
