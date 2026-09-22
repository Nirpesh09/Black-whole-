import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const roleSchema = z.enum(["viewer", "editor", "admin"]);

export type Collaborator = {
  id: string;
  project_id: string;
  email: string;
  user_id: string | null;
  role: "viewer" | "editor" | "admin";
  status: "pending" | "accepted" | "revoked";
  created_at: string;
  accepted_at: string | null;
};

/** Everyone invited to a project, newest first. Visible to the owner and to accepted collaborators. */
export const listCollaborators = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("project_collaborators")
      .select("id, project_id, email, user_id, role, status, created_at, accepted_at")
      .eq("project_id", data.projectId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (rows ?? []) as Collaborator[];
  });

/** Invites someone by email address. The owner must own the project (enforced by RLS). */
export const inviteCollaborator = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        projectId: z.string().uuid(),
        email: z.string().email().max(160),
        role: roleSchema.default("editor"),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId, claims } = context;
    const email = data.email.trim().toLowerCase();
    const myEmail = String((claims as { email?: string }).email ?? "").toLowerCase();
    if (email === myEmail) throw new Error("You already own this project.");

    const { data: row, error } = await supabase
      .from("project_collaborators")
      .upsert(
        {
          project_id: data.projectId,
          email,
          role: data.role,
          status: "pending",
          invited_by: userId,
        },
        { onConflict: "project_id,email" },
      )
      .select("id, project_id, email, user_id, role, status, created_at, accepted_at")
      .single();
    if (error) throw new Error(error.message);
    return row as Collaborator;
  });

export const updateCollaboratorRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), role: roleSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("project_collaborators")
      .update({ role: data.role })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeCollaborator = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("project_collaborators")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Pending invites addressed to the signed-in user's email. */
export const listMyInvites = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, claims } = context;
    const email = String((claims as { email?: string }).email ?? "").toLowerCase();
    if (!email) return [];
    const { data: rows, error } = await supabase
      .from("project_collaborators")
      .select("id, project_id, email, role, status, created_at")
      .eq("status", "pending")
      .ilike("email", email);
    if (error) throw new Error(error.message);
    if (!rows?.length) return [];

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: projects } = await supabaseAdmin
      .from("projects")
      .select("id, name")
      .in(
        "id",
        rows.map((r) => r.project_id),
      );
    const names = new Map((projects ?? []).map((p) => [p.id, p.name]));
    return rows.map((r) => ({ ...r, project_name: names.get(r.project_id) ?? "Untitled project" }));
  });

/** Accepts or declines an invite addressed to the signed-in user's email. */
export const respondToInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), accept: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("project_collaborators")
      .update(
        data.accept
          ? { status: "accepted", user_id: userId, accepted_at: new Date().toISOString() }
          : { status: "revoked" },
      )
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Projects other people shared with this user and that they accepted. */
export const listSharedProjects = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: rows, error } = await supabase
      .from("project_collaborators")
      .select("project_id, role, projects(id, name, updated_at, preview_html)")
      .eq("user_id", userId)
      .eq("status", "accepted");
    if (error) throw new Error(error.message);
    return (rows ?? [])
      .filter((r) => r.projects)
      .map((r) => ({
        id: r.project_id,
        role: r.role as Collaborator["role"],
        name: (r.projects as { name: string }).name,
        updated_at: (r.projects as { updated_at: string }).updated_at,
      }));
  });
