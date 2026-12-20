import { expect, it } from "vitest";
import { cafeFiles, sampleCafe } from "../cafe-example";

it("keeps exported menu and minimum in sync, escapes text and resolves nested links", () => {
  const shop = structuredClone(sampleCafe);
  shop.name = "<script>alert(1)</script>";
  shop.drinks[0].price = "150";
  expect(cafeFiles(shop)[0].content).toContain("From ₹140");
  shop.drinks[1].price = "95";
  const [home, menu] = cafeFiles(shop);
  expect(home.content).toContain("From ₹95");
  expect(home.content).toContain('href="pages/menu.html"');
  expect(menu.content).toContain('href="../index.html"');
  expect(menu.content).toContain("₹95");
  expect(home.content + menu.content).not.toContain("<script>");
  shop.drinks[1].price = "";
  expect(() => cafeFiles(shop)).toThrow(/whole price/);
});
