import assert from "node:assert/strict";
import { test } from "node:test";
import { createOfflineArtifactAuthority } from "./harness2-offline-artifact.mjs";

const file = (body = "ready") => ["index.html", Buffer.from(body)];

test("deterministic revision binds the names and contents, not insertion order", () => {
  const a = createOfflineArtifactAuthority();
  const js = ["assets/page.js", Buffer.from("script")];
  const original = a.capture([file(), js]);
  assert.equal(original.revision, a.capture([js, file()]).revision);
  assert.notEqual(original.revision, a.capture([file("changed"), js]).revision);
  assert.notEqual(original.revision, a.capture([["home.html", file()[1]], js]).revision);
});

test("the fixture server reads immutable captured bytes, not a mutable build", () => {
  const a = createOfflineArtifactAuthority();
  const entry = file();
  const snapshot = a.capture([entry]);
  entry[1].fill(0);
  snapshot.read("index.html").fill(0);
  assert.equal(snapshot.read("index.html").toString(), "ready");
  assert.equal(snapshot.read("not-found.html"), undefined);
});

test("independent checks and preview must both refer to the exact captured snapshot", () => {
  const a = createOfflineArtifactAuthority();
  const old = a.capture([file("old")]);
  const fresh = a.capture([file()]);
  const check = a.issue(fresh, "checks", true);
  const preview = a.issue(fresh, "preview", true);
  assert.equal(a.verify(fresh, check, preview), true);
  assert.equal(a.verify(fresh, check, a.issue(old, "preview", true)), false);
  assert.equal(a.verify(fresh, preview, check), false);
  assert.equal(a.verify(fresh, check, { revision: fresh.revision }), false);
  assert.equal(a.verify(a.capture([file()]), check, preview), false);
  assert.throws(() => a.issue({ ...fresh }, "preview", true), /captured fixture/);
  assert.throws(() => a.issue(fresh, "preview", false), /successful checks/);
});

test("invalid paths, repeated files and oversized snapshots fail closed", () => {
  const a = createOfflineArtifactAuthority();
  for (const name of [
    "../index.html",
    "/index.html",
    "foo//index.html",
    "foo/./index.html",
    "index.html\n",
  ]) {
    assert.throws(() => a.capture([[name, Buffer.from("test")]]), /canonical relative/);
  }
  assert.throws(() => a.capture([file(), file()]), /unique paths/);
  assert.throws(() => a.capture([["big", Buffer.alloc(2 * 1024 * 1024 + 1)]]), /byte cap/);
  assert.throws(() => a.capture([]), /nonempty/);
});
