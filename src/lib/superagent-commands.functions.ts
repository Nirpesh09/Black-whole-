import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { CommandRun } from "./superagent-run.server";

export type { CommandRun };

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

    const { executeSuperagentCommand } = await import("./superagent-run.server");
    return executeSuperagentCommand(userId, data.command);
  });
