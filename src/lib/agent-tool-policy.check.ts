import { strict as assert } from "node:assert";
import { filterToolsForRun, toolAllowed } from "./agent-tool-policy";

const plan = { intent: "code_generation", planMode: true, canBuild: false } as const;
const build = { intent: "code_generation", planMode: false, canBuild: true } as const;
const action = { intent: "real_action", planMode: false, canBuild: false } as const;
const chat = { intent: "conversation", planMode: false, canBuild: false } as const;

// Plan mode must never change the project, run commands, install, publish or touch secrets.
for (const name of [
  "build_website",
  "apply_patch",
  "write_file",
  "rename_file",
  "restore_checkpoint",
  "run_command",
  "install_packages",
  "run_tests",
  "run_dev_server",
  "reset_machine",
  "generate_image",
  "run_skill",
  "publish_site",
  "unpublish_site",
  "manage_secret",
  "manage_config",
  "resolve_watcher_error",
  "browser_click",
  "browser_type",
  "browser_press_key",
  "some_future_tool",
]) {
  assert.equal(toolAllowed(name, plan), false, `${name} must be unavailable in plan mode`);
}

// Plan mode keeps its research and reading tools.
for (const name of ["read_file", "search_code", "web_search", "propose_plan", "browse_website", "github_read_repository"]) {
  assert.equal(toolAllowed(name, plan), true, `${name} must stay available in plan mode`);
}

// A question or connection request never gets code-writing tools.
for (const name of ["write_file", "apply_patch", "build_website", "rename_file", "restore_checkpoint"]) {
  assert.equal(toolAllowed(name, action), false, `${name} must be unavailable outside a build`);
}
assert.equal(toolAllowed("web_search", action), true);
assert.equal(toolAllowed("github_read_repository", action), true);
assert.equal(toolAllowed("manage_secret", action), true);

// A real build gets everything; plain conversation gets nothing.
assert.equal(toolAllowed("write_file", build), true);
assert.equal(toolAllowed("run_command", build), true);
assert.equal(toolAllowed("read_file", chat), false);

const filtered = filterToolsForRun({ read_file: 1, write_file: 2, run_command: 3 }, plan);
assert.deepEqual(Object.keys(filtered), ["read_file"]);

console.log("agent-tool-policy: plan mode is read-only, non-build runs cannot write code");
