import assert from "node:assert/strict";
import { runProjectChecks } from "./project-checks.server";
import { routeRequest } from "./ai-router.server";
import { GAME_SKILLS, getGameSkill } from "./game-skills";
import { selectSpecialistGameSkills } from "./game-specialist-skills";
import { gameProviderChain } from "./game-model-routing";
import { auditGamePreview } from "./game-preview-check.server";

const wrap = (script: string) => `<!doctype html>
<html><head><title>Game</title><meta name="viewport" content="width=device-width">
${script}</head><body><canvas></canvas></body></html>`;
const check = (content: string) => runProjectChecks([{ path: "index.html", content }]);
const validGame =
  wrap(`<script type="importmap">{"imports":{"three":"/vendor/three/three.module.js"}}</script>
<style>body::before { content: "<hud>"; }</style>
<script type="module">import * as THREE from "three"; const label = "<enemy>"; for (let i = 0; i < 3; i++) console.log(label, THREE.REVISION);</script>`);
assert.equal(check(validGame).ok, true, JSON.stringify(check(validGame).issues));
const gameAudit = auditGamePreview([{ path: "index.html", content: validGame }]);
assert.equal(gameAudit.staticChecksPassed, true);
assert.equal(gameAudit.verified, false, "Static checks do not claim a browser playtest");
assert.equal(auditGamePreview([]).staticChecksPassed, false);
assert.equal(check(wrap('<script type="importmap">{"imports":</script>')).ok, false);
assert.equal(check(wrap("<script>const x = ;</script>")).ok, false);
assert.equal(check(wrap('<script type="application/ld+json">{"@type":"Game"}</script>')).ok, true);
assert.equal(check(wrap('<script type="text/plain"><other>data</other></script>')).ok, true);
assert.equal(check("<html><head></head><body><main></body></html>").ok, false);

const ids = GAME_SKILLS.map((skill) => skill.id);
assert.equal(new Set(ids).size, ids.length, "Skill IDs must be unique");
assert.ok(GAME_SKILLS.length >= 40);
for (const skill of GAME_SKILLS) {
  assert.equal(getGameSkill(skill.id)?.method, skill.method);
  assert.ok(skill.method.length > 40);
}
const racing = selectSpecialistGameSkills("Build a 3D kart racing game with touch controls");
assert.ok(racing.some((skill) => skill.id === "racing_handling"));
assert.ok(racing.some((skill) => skill.id === "touch_gestures"));
assert.ok(
  selectSpecialistGameSkills("A mountain world with characters and quests").some(
    (skill) => skill.id === "terrain_navigation",
  ),
);
assert.equal(selectSpecialistGameSkills("hello", 0).length, 0);
assert.equal(
  selectSpecialistGameSkills("fix the broken game", 1, "mountains characters racing")[0]?.id,
  "game_regression",
);
assert.ok(
  selectSpecialistGameSkills("game characters mountains weather racing shooting mobile").length <=
    6,
);

const before = { ...process.env };
assert.deepEqual(gameProviderChain("power", []), { modelId: "power", chain: ["power"] });
assert.deepEqual(gameProviderChain("groq", ["groq", "cerebras"], "nvidia-game"), {
  modelId: "nvidia-game",
  chain: ["nvidia-game", "groq", "cerebras"],
});
assert.deepEqual(gameProviderChain("groq", ["groq", "nvidia-game"], "nvidia-game"), {
  modelId: "nvidia-game",
  chain: ["nvidia-game", "groq"],
});
try {
  process.env.CEREBRAS_API_KEY = "fixture-key";
  process.env.GROQ_API_KEY = "fixture-key";
  const route = routeRequest({ prompt: "Build a 3D game", isGame: true });
  assert.equal(route.routeClass, "game");
  assert.equal(route.price, 2);
  assert.ok(route.chain.includes("cerebras"));
  assert.ok(route.chain.includes("groq"));
} finally {
  for (const key of ["CEREBRAS_API_KEY", "GROQ_API_KEY"]) {
    if (before[key] === undefined) delete process.env[key];
    else process.env[key] = before[key];
  }
}
console.log(
  `Game checks passed: 3D HTML validation, ${ids.length} skills and configured-provider routing.`,
);
