// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { executeSuperagentCommand } from "../superagent-run.server";
const sandbox = vi.hoisted(() => ({
  files: { makeDir: vi.fn(), write: vi.fn() },
  commands: {
    run: vi.fn(async () => {
      throw Object.assign(new Error("compile"), {
        exitCode: 2,
        stderr: "main.ts: type error",
        stdout: "ghp_0000000000000000",
      });
    }),
  },
  kill: vi.fn(async () => true),
}));
vi.mock("@e2b/code-interpreter", () => ({ Sandbox: { create: async () => sandbox } }));
afterEach(() => {
  vi.unstubAllEnvs();
});
it("stages multiple sources, preserves nonzero exits, masks output and releases a disposable machine", async () => {
  vi.stubEnv("E2B_API_KEY", "fixture");
  const result = await executeSuperagentCommand("test", "tsc", [
    { path: "/main.ts", content: "import './types'" },
    { path: "types.ts", content: "export {}" },
  ]);
  expect(sandbox.files.write).toHaveBeenCalledWith([
    { path: "/home/user/project/main.ts", data: "import './types'" },
    { path: "/home/user/project/types.ts", data: "export {}" },
  ]);
  expect(result).toMatchObject({
    exitCode: 2,
    stderr: "main.ts: type error",
    stdout: "ghp_[redacted]",
  });
  expect(sandbox.kill).toHaveBeenCalledTimes(1);
});
