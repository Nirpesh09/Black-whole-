import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  TERMINAL_ALLOWED_HOSTS,
  TERMINAL_COMMAND_TIMEOUT_MS,
  TERMINAL_SANDBOX_TIMEOUT_MS,
  appendLimited,
  assertCommandAllowed,
} from "@/lib/terminal-policy";

export const getProjectTerminalStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({
    configured: Boolean(process.env['E2B_API_KEY']),
    isolation: "E2B microVM",
    commandTimeoutMs: TERMINAL_COMMAND_TIMEOUT_MS,
    networkPolicy: "Package registries and GitHub only",
  }));

export const runProjectTerminalCommand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { projectId: string; command: string }) =>
    z.object({
      projectId: z.string().uuid(),
      command: z.string().trim().min(1).max(1000),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    assertCommandAllowed(data.command);
    const apiKey = process.env['E2B_API_KEY'];
    if (!apiKey) {
      return {
        ok: false,
        unavailable: true,
        stdout: "",
        stderr: "Isolated terminal unavailable: E2B_API_KEY is not configured.",
        exitCode: null,
        network: [] as string[],
      };
    }

    const { data: project, error } = await context.supabase
      .from("projects")
      .select("id, preview_html")
      .eq("id", data.projectId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!project) throw new Error("Project not found.");

    const { Sandbox } = await import("@e2b/code-interpreter");
    const sandbox = await Sandbox.create({
      apiKey,
      timeoutMs: TERMINAL_SANDBOX_TIMEOUT_MS,
      metadata: { projectId: data.projectId, userId: context.userId },
      network: {
        allowOut: TERMINAL_ALLOWED_HOSTS,
        denyOut: ({ allTraffic }) => [allTraffic],
        allowPublicTraffic: false,
      },
    });

    let stdout = "";
    let stderr = "";
    try {
      await sandbox.files.makeDir("/home/user/project");
      await sandbox.files.write("/home/user/project/index.html", project.preview_html ?? "<!doctype html><title>Warp project</title>");
      const result = await sandbox.commands.run(data.command, {
        cwd: "/home/user/project",
        timeoutMs: TERMINAL_COMMAND_TIMEOUT_MS,
        onStdout: (chunk: string) => { stdout = appendLimited(stdout, chunk); },
        onStderr: (chunk: string) => { stderr = appendLimited(stderr, chunk); },
      });
      return {
        ok: result.exitCode === 0,
        unavailable: false,
        stdout,
        stderr,
        exitCode: result.exitCode,
        network: TERMINAL_ALLOWED_HOSTS,
      };
    } finally {
      await sandbox.kill().catch(() => false);
    }
  });
