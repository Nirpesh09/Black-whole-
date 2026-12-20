import { expect, it } from "vitest";
import { isAdSenseArticle } from "../adsense";

it("requires explicit article approval on the publisher host", () => {
  const host = "blackwhole.online";
  expect(isAdSenseArticle("guide", host, "")).toBe(false);
  expect(isAdSenseArticle("guide", host, "*")).toBe(false);
  expect(isAdSenseArticle("guide", host, "guide-two")).toBe(false);
  expect(isAdSenseArticle("guide", host, "first, guide")).toBe(true);
  expect(isAdSenseArticle(undefined, host, "guide")).toBe(false);
  expect(isAdSenseArticle("guide", "tenant." + host, "guide")).toBe(false);
});
