import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const COMMAND_TIMEOUT_MS = 45_000;
const SANDBOX_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_BYTES = 200_000;
const DENIED = [
  /(^|\s)(sudo|su|mount|umount|iptables|nft|systemctl|service|reboot|shutdown)\b/i,
  /(^|\s)(docker|podman|kubectl)\b/i,
  /\/proc\/|\/sys\/|\/dev\//i,
  /(^|\s)(curl|wget|nc|ncat|socat|ssh|scp)\b/i,
  /\b(chmod\s+[0-7]*7[0-7]*|chown)\b/i,
];

function assertAllowed(command: string) {
  if (DENIED.some((pattern) => pattern.test(command))) {
    throw new Error("Command rejected by the sandbox safety policy.");
  }
}

function appendLimited(current: string, chunk: string) {
  if (current.length >= MAX_OUTPUT_BYTES) return current;
  return (current + chunk).slice(0, MAX_OUTPUT_BYTES);
}

export const getProjectTerminalStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({
    configured: Boolean(process.env['E2B_API_KEY']),
    isolation: "E2B microVM",
    commandTimeoutMs: COMMAND_TIMEOUT_MS,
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
    assertAllowed(data.command);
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
      timeoutMs: SANDBOX_TIMEOUT_MS,
      metadata: { projectId: data.projectId, userId: context.userId },
      network: {
        allowOut: ["registry.npmjs.org", "github.com", "objects.githubusercontent.com"],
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
        timeoutMs: COMMAND_TIMEOUT_MS,
        onStdout: (chunk) => { stdout = appendLimited(stdout, chunk); },
        onStderr: (chunk) => { stderr = appendLimited(stderr, chunk); },
      });
      return {
        ok: result.exitCode === 0,
        unavailable: false,
        stdout,
        stderr,
        exitCode: result.exitCode,
        network: ["registry.npmjs.org", "github.com", "objects.githubusercontent.com"],
      };
    } finally {
      await sandbox.kill().catch(() => false);
    }
  });