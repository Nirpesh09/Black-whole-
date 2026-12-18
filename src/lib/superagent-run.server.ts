import { validSandboxFiles } from "./agent-toolchains";
// Server-only Superagent command execution on a disposable isolated machine.
// Callers are responsible for authorising the user before calling this.

export type CommandRun = {
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  network: string[];
};

export async function executeSuperagentCommand(
  userId: string,
  command: string,
  files: { path: string; content: string }[] = [],
): Promise<CommandRun> {
  const {
    assertCommandAllowed,
    appendLimited,
    SUPERAGENT_ALLOWED_HOSTS,
    SUPERAGENT_COMMAND_TIMEOUT_MS,
    SUPERAGENT_SANDBOX_TIMEOUT_MS,
  } = await import("./terminal-policy");
  assertCommandAllowed(command, "superagent");
  if (!validSandboxFiles(files))
    throw new Error("Invalid, duplicate or oversized sandbox file set.");

  const apiKey = process.env["E2B_API_KEY"];
  if (!apiKey) throw new Error("The isolated command runner is not configured.");

  const { Sandbox } = await import("@e2b/code-interpreter");
  const { redactSecrets } = await import("./agent-sandbox.server");
  const started = Date.now();
  const sandbox = await Sandbox.create({
    apiKey,
    timeoutMs: SUPERAGENT_SANDBOX_TIMEOUT_MS,
    metadata: { userId, surface: "superagent" },
    network: {
      allowOut: SUPERAGENT_ALLOWED_HOSTS,
      denyOut: ({ allTraffic }) => [allTraffic],
      allowPublicTraffic: false,
    },
  });

  let stdout = "";
  let stderr = "";
  try {
    const cwd = "/home/user/project";
    await sandbox.files.makeDir(cwd);
    if (files.length)
      await sandbox.files.write(
        files.map((f) => ({ path: cwd + "/" + f.path.replace(/^\//, ""), data: f.content })),
      );
    const result = await sandbox.commands
      .run(command, {
        cwd,
        timeoutMs: SUPERAGENT_COMMAND_TIMEOUT_MS,
        onStdout: (chunk) => {
          stdout = appendLimited(stdout, chunk);
        },
        onStderr: (chunk) => {
          stderr = appendLimited(stderr, chunk);
        },
      })
      .catch((error: unknown) => {
        const failed = error as { exitCode?: unknown; stdout?: string; stderr?: string };
        if (typeof failed?.exitCode !== "number") throw error;
        return { exitCode: failed.exitCode, stdout: failed.stdout, stderr: failed.stderr };
      });
    return {
      command: redactSecrets(command),
      stdout: redactSecrets(appendLimited("", stdout || result.stdout || "")),
      stderr: redactSecrets(appendLimited("", stderr || result.stderr || "")),
      exitCode: result.exitCode,
      durationMs: Date.now() - started,
      network: SUPERAGENT_ALLOWED_HOSTS,
    };
  } finally {
    await sandbox.kill().catch(() => false);
  }
}
