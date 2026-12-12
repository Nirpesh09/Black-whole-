import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { chromium } from "playwright-core";
import { createPilotBrowserInspector } from "./harness2-browser-inspector.mjs";
import { createOfflineArtifactAuthority } from "./harness2-offline-artifact.mjs";

const pageHtml = (body) => "<!doctype html><meta charset=utf-8><title>Pilot fixture</title>" + body;
const form = `<form novalidate><input data-testid="email-input" type="email">
<button data-testid="submit-form">Save</button><p data-testid="email-error" hidden>Invalid</p>
<p data-testid="form-confirmation" hidden>Saved locally</p></form>
<script>
const input = document.querySelector("input");
document.querySelector("form").onsubmit = (event) => {
  event.preventDefault();
  const valid = input.value.includes("@");
  document.querySelector('[data-testid="email-error"]').hidden = valid;
  document.querySelector('[data-testid="form-confirmation"]').hidden = !valid;
  if (valid && MUST_TRY_REQUEST) fetch("/submit?example=anonymous").catch(() => {});
};
</script>`;

test("real loopback Chromium passes the three good fixtures and blocks a network form submit", async () => {
  let active = "workshop-filter";
  let submissions = 0;
  const server = createServer((req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    if (u.pathname === "/submit") {
      submissions++;
      res.end("unexpected");
      return;
    }
    const content =
      active === "workshop-filter"
        ? u.pathname === "/schedule"
          ? `<h1 data-testid="workshop-heading">Workshop calendar</h1>
           <button data-testid="language-hi" onclick="document.querySelector('h1').textContent='कार्यशाला'">हिन्दी</button>
           <button data-testid="filter-pottery" onclick="document.querySelector('#paint').hidden=true">Pottery</button>
           <section data-testid="workshop-results"><article data-testid="workshop-card">Pottery basics</article>
           <article id="paint" data-testid="workshop-card">Painting basics</article></section>`
          : '<a data-testid="schedule-link" href="/schedule">Schedule</a>'
        : active === "seeded-edit"
          ? u.pathname === "/about"
            ? '<h1 data-testid="about-heading">About this garden</h1>'
            : `<button data-testid="catalog-sort" onclick="document.querySelector('ul').append(document.querySelector('#fern'))">Sort A to Z</button>
             <ul><li id="fern" data-testid="catalog-card">Fern</li><li data-testid="catalog-card">Aster</li></ul>`
          : form.replace("MUST_TRY_REQUEST", active === "bad-form" ? "true" : "false");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(pageHtml(content));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      ...(process.env.PILOT_CHROMIUM_PATH
        ? { executablePath: process.env.PILOT_CHROMIUM_PATH }
        : {}),
    });
    const inspect = createPilotBrowserInspector({
      browser,
      resolvePrivateArtifact: async () => ({
        origin: "http://127.0.0.1:" + server.address().port,
        claimedVerified: true,
      }),
    });
    for (const workloadId of ["workshop-filter", "local-form", "seeded-edit"]) {
      active = workloadId;
      const evidence = await inspect({
        artifactRef: workloadId,
        workloadId,
        environment: "isolated-qa",
      });
      assert.ok(Object.values(evidence.checks).length >= 2);
      assert.ok(Object.values(evidence.checks).every(Boolean), JSON.stringify(evidence.checks));
    }
    active = "bad-form";
    const bad = await inspect({
      artifactRef: active,
      workloadId: "local-form",
      environment: "isolated-qa",
    });
    assert.equal(bad.checks["valid-confirmed"], true);
    assert.equal(bad.checks["no-network-submit"], false);
    assert.equal(submissions, 0);
  } finally {
    await browser?.close();
    await new Promise((done) => server.close(done));
  }
});

test("external artifact origin rejects before opening a browser", async () => {
  const inspect = createPilotBrowserInspector({
    browser: {
      newContext() {
        assert.fail("browser opened");
      },
    },
    resolvePrivateArtifact: async () => ({
      origin: "https://example.invalid",
      claimedVerified: true,
    }),
  });
  await assert.rejects(
    inspect({ artifactRef: "bad", workloadId: "local-form", environment: "isolated-qa" }),
    /loopback/,
  );
});

test("Chromium preview evidence cannot verify a newer immutable build", async () => {
  const authority = createOfflineArtifactAuthority();
  const capturedForm = (label) =>
    authority.capture([
      [
        "index.html",
        Buffer.from(
          pageHtml(form.replace("MUST_TRY_REQUEST", "false") + `<footer>${label}</footer>`),
        ),
      ],
    ]);
  const earlier = capturedForm("First build");
  const current = capturedForm("Rebuilt");
  assert.notEqual(earlier.revision, current.revision);

  const servers = new Map();
  let browser;
  try {
    for (const snapshot of [earlier, current]) {
      const server = createServer((req, res) => {
        if (req.method !== "GET" || req.url !== "/") {
          res.writeHead(404).end();
          return;
        }
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(snapshot.read("index.html"));
      });
      servers.set(snapshot.revision, server);
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
    }
    browser = await chromium.launch({
      headless: true,
      ...(process.env.PILOT_CHROMIUM_PATH
        ? { executablePath: process.env.PILOT_CHROMIUM_PATH }
        : {}),
    });
    const inspect = createPilotBrowserInspector({
      browser,
      resolvePrivateArtifact: async (artifactRef) => ({
        origin: "http://127.0.0.1:" + servers.get(artifactRef).address().port,
        claimedVerified: false,
      }),
    });
    const previewReceipt = async (snapshot) => {
      const result = await inspect({
        artifactRef: snapshot.revision,
        workloadId: "local-form",
        environment: "isolated-qa",
      });
      assert.equal(result.claimedVerified, false);
      assert.equal(result.checks["valid-confirmed"], true);
      assert.equal(result.checks["no-network-submit"], true);
      return authority.issue(snapshot, "preview", Object.values(result.checks).every(Boolean));
    };
    // The static check is separate from preview and evaluates captured bytes.
    const file = current.read("index.html").toString("utf8");
    const check = authority.issue(current, "checks", file.includes("<footer>Rebuilt</footer>"));
    assert.equal(authority.verify(current, check, await previewReceipt(earlier)), false);
    assert.equal(authority.verify(current, check, await previewReceipt(current)), true);
  } finally {
    try {
      await browser?.close();
    } finally {
      await Promise.all(
        [...servers.values()].map((server) => new Promise((done) => server.close(done))),
      );
    }
  }
});
