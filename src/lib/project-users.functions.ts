import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const projectSchema = z.object({ projectId: z.string().uuid() });

export type AppUser = {
  id: string;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
};

/**
 * Live list of the end-users who signed up on the user's own app.
 * Reads from the project's connected Supabase (SUPABASE_URL config +
 * SUPABASE_SERVICE_KEY secret, same source as the Database section).
 * Returns an empty list with `connected: false` when no database is linked.
 */
export const listAppUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => projectSchema.parse(d))
  .handler(async ({ data, context }): Promise<{ connected: boolean; users: AppUser[] }> => {
    const { supabase, userId } = context as any;

    const { data: project } = await supabase
      .from("projects")
      .select("id")
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!project) throw new Error("Project not found");

    const { data: configs } = await supabase
      .from("project_configs")
      .select("key, value")
      .eq("project_id", data.projectId)
      .in("key", ["SUPABASE_URL"]);
    const url = (configs ?? []).find((c: any) => c.key === "SUPABASE_URL")?.value ?? null;

    const { data: secrets } = await supabase
      .from("project_secrets")
      .select("key, value_encrypted")
      .eq("project_id", data.projectId)
      .eq("key", "SUPABASE_SERVICE_KEY");
    const encService = (secrets ?? [])[0]?.value_encrypted ?? null;

    if (!url || !encService) return { connected: false, users: [] };
    // Only a real hosted project address may receive the stored key; any other
    // configured host (internal, arbitrary) is treated as not connected.
    let safeBase: string;
    try {
      const u = new URL(url);
      if (u.protocol !== "https:" || !/^[a-z0-9]{20}\.supabase\.co$/.test(u.hostname) || u.port) {
        return { connected: false, users: [] };
      }
      safeBase = u.origin;
    } catch {
      return { connected: false, users: [] };
    }

    try {
      const { decryptConnectorKey } = await import("@/lib/connector-crypto.server");
      const serviceKey = decryptConnectorKey(encService);
      if (!serviceKey) return { connected: false, users: [] };
      const res = await fetch(`${safeBase}/auth/v1/admin/users`, {
        redirect: "manual",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      });
      if (!res.ok) return { connected: true, users: [] };
      const json = (await res.json()) as { users?: any[] };
      const users: AppUser[] = (json.users ?? []).map((u: any) => ({
        id: u.id,
        email: u.email ?? null,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at ?? null,
      }));
      return { connected: true, users };
    } catch {
      return { connected: true, users: [] };
    }
  });
