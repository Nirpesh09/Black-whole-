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

  it("accepts a clean link when the page lives under pages/", () => {
    expect(
      verifySiteLinks({
        "/index.html": '<a href="tutors">Tutors</a>',
        "/pages/tutors.html": "<h1>Tutors</h1>",
      }),
    ).toEqual([]);
    expect(
      verifySiteLinks({
        "/index.html": '<a href="/pricing">Pricing</a>',
        "/pages/pricing.html": "<h1>Pricing</h1>",
      }),
    ).toEqual([]);
    expect(
      verifySiteLinks({
        "/pages/tutors.html": '<a href="../pricing">Pricing</a>',
        "/pages/pricing.html": "<h1>Pricing</h1>",
      }),
    ).toEqual([]);
  });

  it("reports a clean link whose page does not exist", () => {
    expect(
      verifySiteLinks({ "/index.html": '<a href="tutors">Tutors</a>' }),
    ).toEqual([
      { file: "/index.html", target: "tutors", reason: "link points at a page that does not exist" },
    ]);
    expect(
      verifySiteLinks({ "/index.html": '<a href="/pricing">Pricing</a>' }),
    ).toEqual([
      { file: "/index.html", target: "/pricing", reason: "link points at a page that does not exist" },
    ]);
  });

  it("does not flag a form action the platform rewrites at serve time", () => {
    expect(
      verifySiteLinks({
        "/index.html":
          '<form data-bw-form="contact" action="/thanks"><input name="n"></form>',
      }),
    ).toEqual([]);
  });
