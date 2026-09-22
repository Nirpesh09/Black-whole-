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
): Promise<CommandRun> {
  const {
    assertCommandAllowed,
    appendLimited,
    SUPERAGENT_ALLOWED_HOSTS,
    SUPERAGENT_COMMAND_TIMEOUT_MS,
    SUPERAGENT_SANDBOX_TIMEOUT_MS,
  } = await import("./terminal-policy");
  assertCommandAllowed(command, "superagent");

  const apiKey = process.env["E2B_API_KEY"];
  if (!apiKey) throw new Error("The isolated command runner is not configured.");

  const { Sandbox } = await import("@e2b/code-interpreter");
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
    const result = await sandbox.commands.run(command, {
      cwd: "/home/user",
      timeoutMs: SUPERAGENT_COMMAND_TIMEOUT_MS,
      onStdout: (chunk) => {
        stdout = appendLimited(stdout, chunk);
      },
      onStderr: (chunk) => {
        stderr = appendLimited(stderr, chunk);
      },
    });
    return {
      command,
      stdout,
      stderr,
      exitCode: result.exitCode,
      durationMs: Date.now() - started,
      network: SUPERAGENT_ALLOWED_HOSTS,
    };
  } finally {
    await sandbox.kill().catch(() => false);
  }
}
