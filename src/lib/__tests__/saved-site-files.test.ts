import { describe, expect, it } from "vitest";
import { savedSiteFiles } from "../saved-site-files";
import { verifySiteLinks } from "../site-platform.server";
const row = (path: string, content: string, file_set_id = "active") => ({parts:{project_file:{path,content,file_set_id}}});
describe("saved publishing files", () => {
 it("includes product.html when re-opened client state only contains index.html", () => {
  const files=savedSiteFiles([row('product.html','<h1>Product</h1>'),row('index.html','<a href="product.html">Product</a>')]);
  expect(files.map(f=>f.path)).toEqual(['product.html','index.html']);
  expect(verifySiteLinks(Object.fromEntries(files.map(f=>['/'+f.path,f.content])))).toEqual([]);
 });
 it("keeps newest versions and excludes inactive file sets", () => {
  expect(savedSiteFiles([row('index.html','new'),row('index.html','old'),row('old.html','obsolete','inactive')])).toEqual([{path:'index.html',content:'new'}]);
 });
});
