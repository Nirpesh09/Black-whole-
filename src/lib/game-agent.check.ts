import assert from "node:assert/strict";
import { checkGameCandidate, GAME_AGENT_TOOLS, resolveGameDimension } from "./game-agent.server";
import { THREE_VENDOR_PATH } from "./game-mode";
import { runProjectChecks } from "./project-checks.server";
import { observeGamePreview } from "./game-preview";
import { filterToolsForRun } from "./agent-tool-policy";

const documentWith = (head: string, script: string) =>
  `<!doctype html><html><head><title>Orbit</title><meta name="viewport" content="width=device-width">${head}</head><body><canvas></canvas>${script}</body></html>`;

const importMap = `<script type="importmap">{"imports":{"three":"${THREE_VENDOR_PATH}"}}</script>`;
const orbit = documentWith(
  importMap,
  `<script type="module">
  import * as THREE from "three";
  const renderer = new THREE.WebGLRenderer();
  const overlay = "<strong>Orbit</strong>";
  document.body.dataset.gameReady = "1";
</script>`,
);
const platformer = documentWith(
  "",
  `<script>
  const canvas = document.querySelector("canvas");
  canvas.getContext("2d").fillRect(0, 0, 8, 8);
  document.body.dataset.gameReady = "1";
</script>`,
);

assert.equal(checkGameCandidate(orbit, "3d").ok, true);
assert.equal(checkGameCandidate(platformer, "2d").ok, true);
assert.equal(checkGameCandidate(platformer, "3d").ok, false);
assert.equal(
  checkGameCandidate(orbit.replace(THREE_VENDOR_PATH, "https://cdn.example/three.js"), "3d").ok,
  false,
);
assert.equal(
  checkGameCandidate(orbit.replace("new THREE.WebGLRenderer()", "new *"), "3d").ok,
  false,
);
assert.equal(
  checkGameCandidate(documentWith("", "<script src='game.js'></script>"), "2d").ok,
  false,
);
assert.equal(
  checkGameCandidate(documentWith("", '<script>import * as THREE from "three";</script>'), "2d").ok,
  false,
);
assert.equal(
  runProjectChecks([{ path: "index.html", content: orbit.replace('"imports":', '"imports"') }]).ok,
  false,
);
assert.equal(
  runProjectChecks([
    {
      path: "index.html",
      content: documentWith('<script type="application/ld+json">{"name":"Orbit"}</script>', ""),
    },
  ]).ok,
  true,
);
assert.equal(resolveGameDimension("Racing game", { artDirection: "Pixel art" }), "3d");
assert.equal(resolveGameDimension("Racing game", { answers: [{ answer: "Pixel art" }] }), "2d");
assert.equal(resolveGameDimension("Racing game", null, platformer), "2d");
assert.equal(resolveGameDimension("2D platformer", null, orbit), "3d");
assert.equal(GAME_AGENT_TOOLS.has("run_command"), false);
assert.equal(GAME_AGENT_TOOLS.has("build_website"), false);
const tools = Object.fromEntries([...GAME_AGENT_TOOLS].map((name) => [name, name]));
assert.equal(
  filterToolsForRun(tools, {
    intent: "code_generation",
    planMode: true,
    canBuild: false,
  }).write_file,
  undefined,
);
assert.equal(
  filterToolsForRun(tools, {
    intent: "code_generation",
    planMode: false,
    canBuild: true,
  }).write_file,
  "write_file",
);
const observed = observeGamePreview(orbit, 5);
assert.ok(observed.includes("bw-game-preview"));
assert.ok(observed.indexOf("bw-game-preview") < observed.indexOf(importMap));
console.log("Game agent checks passed.");
