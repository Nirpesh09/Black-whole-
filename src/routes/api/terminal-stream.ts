import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import {
  TERMINAL_ALLOWED_HOSTS,
  TERMINAL_COMMAND_TIMEOUT_MS,
  TERMINAL_SANDBOX_TIMEOUT_MS,
  isCommandAllowed,
} from "@/lib/terminal-policy";

const BodySchema = z.object({
  projectId: z.string().uuid(),
  command: z.string().trim().min(1).max(1000),
});

function sse(event: string, payload: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

export const Route = createFileRoute("/api/terminal-stream")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authHeader = request.headers.get("authorization") ?? "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
        if (!token || token.split(".").length !== 3) {
          return new Response("Unauthorized", { status: 401 });
        }

        const supabaseUrl = process.env['SUPABASE_URL'];
        const supabaseKey =
          process.env['SUPABASE_PUBLISHABLE_KEY'] || process.env['SUPABASE_ANON_KEY'];
        if (!supabaseUrl || !supabaseKey) {
          return new Response("Backend not configured", { status: 500 });
        }

        const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
          global: {
            fetch: (input, init) => {
              const headers = new Headers(init?.headers);
              if (supabaseKey.startsWith("sb_")) headers.delete("Authorization");
              else headers.set("Authorization", `Bearer ${token}`);
              headers.set("apikey", supabaseKey);
              if (supabaseKey.startsWith("sb_")) headers.set("Authorization", `Bearer ${token}`);
              return fetch(input, { ...init, headers });
            },
          },
          auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
        });

        const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
        const userId = claimsData?.claims?.sub;
        if (claimsError || !userId) return new Response("Unauthorized", { status: 401 });

        let body: z.infer<typeof BodySchema>;
        try {
          body = BodySchema.parse(await request.json());
        } catch {
          return new Response("Invalid request", { status: 400 });
        }

        if (!isCommandAllowed(body.command)) {
          return new Response("Command rejected by the sandbox safety policy.", { status: 403 });
        }

        const apiKey = process.env['E2B_API_KEY'];
        if (!apiKey) {
          return new Response("Isolated terminal unavailable: E2B_API_KEY is not configured.", {
            status: 503,
          });
        }

        const { data: project, error: projectError } = await supabase
          .from("projects")
          .select("id, preview_html")
          .eq("id", body.projectId)
          .eq("user_id", userId)
          .maybeSingle();
        if (projectError) return new Response("Project lookup failed", { status: 500 });
        if (!project) return new Response("Project not found", { status: 404 });

        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            const send = (event: string, payload: unknown) => {
              try {
                controller.enqueue(encoder.encode(sse(event, payload)));
              } catch {
                /* client disconnected */
              }
            };

            send("start", {
              command: body.command,
              network: TERMINAL_ALLOWED_HOSTS,
              timeoutMs: TERMINAL_COMMAND_TIMEOUT_MS,
            });

            const { Sandbox } = await import("@e2b/code-interpreter");
            let sandbox: Awaited<ReturnType<typeof Sandbox.create>> | null = null;
            try {
              sandbox = await Sandbox.create({
                apiKey,
                timeoutMs: TERMINAL_SANDBOX_TIMEOUT_MS,
                metadata: { projectId: body.projectId, userId },
                network: {
                  allowOut: TERMINAL_ALLOWED_HOSTS,
                  denyOut: ({ allTraffic }) => [allTraffic],
                  allowPublicTraffic: false,
                },
              });
              await sandbox.files.makeDir("/home/user/project");
              await sandbox.files.write(
                "/home/user/project/index.html",
                project.preview_html ?? "<!doctype html><title>Warp project</title>",
              );

              const result = await sandbox.commands.run(body.command, {
                cwd: "/home/user/project",
                timeoutMs: TERMINAL_COMMAND_TIMEOUT_MS,
                onStdout: (chunk: string) => send("stdout", { chunk }),
                onStderr: (chunk: string) => send("stderr", { chunk }),
              });
              send("exit", { exitCode: result.exitCode, ok: result.exitCode === 0 });
            } catch (error) {
              send("error", {
                message: error instanceof Error ? error.message : "Command failed.",
              });
            } finally {
              await sandbox?.kill().catch(() => false);
              try {
                controller.close();
              } catch {
                /* already closed */
              }
            }
          },
        });

        return new Response(stream, {
          headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-store",
            Connection: "keep-alive",
          },
        });
      },
    },
  },
});
