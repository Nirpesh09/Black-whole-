import { describe, expect, it } from "vitest";
import { verifySiteLinks } from "../site-platform.server";
describe("publish link checks", () => {
  it("reports the missing product page instead of disguising it as a homepage link", () => {
    expect(verifySiteLinks({"/index.html": '<a href="product.html">Product</a>'})).toEqual([
      {file: "/index.html", target: "product.html", reason: "link points at a page that does not exist"},
    ]);
  });
  it("accepts the product link once its destination exists", () => {
    expect(verifySiteLinks({"/index.html": '<a href="product.html">Product</a>', "/product.html": '<h1>Product</h1>'})).toEqual([]);
  });
});
