import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type CommandRun = {
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  network: string[];
};

/**
 * Superagent command runner.
 *
 * Every run gets a fresh disposable machine, wider network and package-install
 * access than the project agent, and real stdout/stderr/exit codes. Nothing is
 * simulated: if a command cannot run, the error is returned as-is.
 */
export const runSuperagentCommand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { command: string }) =>
    z.object({ command: z.string().trim().min(1).max(2000) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<CommandRun> => {
    const { supabase, userId } = context;

    const [{ data: profile }, { data: isAdmin }] = await Promise.all([
      supabase.from("profiles").select("plan").eq("id", userId).maybeSingle(),
      supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    ]);
    if (profile?.plan !== "pro" && !isAdmin) {
      throw new Error("Superagent commands are available on the Pro plan.");
    }

    const {
      assertCommandAllowed,
      appendLimited,
      SUPERAGENT_ALLOWED_HOSTS,
      SUPERAGENT_COMMAND_TIMEOUT_MS,
      SUPERAGENT_SANDBOX_TIMEOUT_MS,
    } = await import("./terminal-policy");
    assertCommandAllowed(data.command, "superagent");

    const apiKey = process.env['E2B_API_KEY'];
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
      const result = await sandbox.commands.run(data.command, {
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
        command: data.command,
        stdout,
        stderr,
        exitCode: result.exitCode,
        durationMs: Date.now() - started,
        network: SUPERAGENT_ALLOWED_HOSTS,
      };
    } finally {
      await sandbox.kill().catch(() => false);
    }
  });
