// Runnable check for the agent's debugging playbooks.
// Run with: bun src/lib/agent-debug-playbooks.check.ts
// It fails loudly if the catalogue the SuperAgent is taught ever drifts.
import assert from "node:assert/strict";
import {
  DEBUG_PLAYBOOKS,
  getPlaybook,
  playbookListForPrompt,
  playbookText,
} from "./agent-debug-playbooks";

assert.equal(DEBUG_PLAYBOOKS.length, 20, "expected 20 playbooks");
assert.equal(
  new Set(DEBUG_PLAYBOOKS.map((p) => p.name)).size,
  DEBUG_PLAYBOOKS.length,
  "playbook names must be unique",
);

const reproduce = getPlaybook("reproduce_first");
assert.ok(reproduce, "reproduce_first must exist");
assert.ok(
  reproduce.when.includes("before you change one line"),
  "reproduce_first must be gated on reproducing before editing",
);
assert.ok(reproduce.method.length >= 4, "a playbook must be a real ordered method");
assert.ok(getPlaybook("Reproduce_First"), "lookup must be case-insensitive");
assert.equal(getPlaybook("definitely_not_a_playbook"), undefined);

const verify = getPlaybook("verify_after_fix");
assert.ok(verify, "verify_after_fix must exist");
const text = playbookText(verify);
assert.ok(text.startsWith("PLAYBOOK: verify_after_fix"), "text must name the playbook");
assert.ok(text.includes("1. "), "steps must be numbered");
assert.ok(
  text.includes("Do not report the job done until:"),
  "every playbook must end with its proof condition",
);

const list = playbookListForPrompt();
assert.equal(list.split("\n").length, DEBUG_PLAYBOOKS.length, "the prompt list must cover every playbook");
assert.ok(list.includes("- spawn_agent") === false, "the list must only contain playbooks");
for (const p of DEBUG_PLAYBOOKS) assert.ok(list.includes(`- ${p.name}:`), `${p.name} missing from prompt list`);

console.log(`OK: ${DEBUG_PLAYBOOKS.length} playbooks verified`);
