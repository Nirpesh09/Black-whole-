import { verifiedMembershipEmail } from "./verified-membership-email.server";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const roleSchema = z.enum(["viewer", "editor", "admin"]);

/**
 * Throws "Project not found" unless the project belongs to the caller.
 * The old handlers relied on RLS alone ("enforced by RLS" comments) —
 * a missing or misapplied policy turned every id-only call into a
 * cross-user read/write. Owner-only here: RLS policy "Owners manage
 * project collaborators" agrees.
 */
async function assertProjectOwner(
  supabase: SupabaseClient<Database>,
  projectId: string,
  userId: string,
): Promise<void> {
  const { data: project } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!project) throw new Error("Project not found");
}

/** The collaborator row's project, for owner checks on id-only calls. */
async function collaboratorProjectId(
  supabase: SupabaseClient<Database>,
  collaboratorId: string,
): Promise<string | null> {
  const { data: row } = await supabase
    .from("project_collaborators")
    .select("project_id")
    .eq("id", collaboratorId)
    .maybeSingle();
  return (row?.project_id as string | null) ?? null;
}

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
    const { supabase, userId } = context;
    await assertProjectOwner(supabase, data.projectId, userId);
    const { data: rows, error } = await supabase
      .from("project_collaborators")
      .select("id, project_id, email, user_id, role, status, created_at, accepted_at")
      .eq("project_id", data.projectId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (rows ?? []) as Collaborator[];
  });

/** Invites someone by email address. The owner must own the project (checked explicitly here, not only by RLS). */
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
    await assertProjectOwner(supabase, data.projectId, userId);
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
    const { supabase, userId } = context;
    const projectId = await collaboratorProjectId(supabase, data.id);
    if (!projectId) throw new Error("Collaborator not found");
    await assertProjectOwner(supabase, projectId, userId);
    // Affected-row check: the old code returned { ok: true } even when
    // RLS matched zero rows. Selecting the row back turns a silent
    // no-op into an honest "not found" instead of a fake success.
    const { data: rows, error } = await supabase
      .from("project_collaborators")
      .update({ role: data.role })
      .eq("id", data.id)
      .select("id");
    if (error) throw new Error(error.message);
    if (!rows?.length) throw new Error("Collaborator not found");
    return { ok: true };
  });

export const removeCollaborator = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const projectId = await collaboratorProjectId(supabase, data.id);
    if (!projectId) throw new Error("Collaborator not found");
    await assertProjectOwner(supabase, projectId, userId);
    // Affected-row check (see updateCollaboratorRole): never report
    // success for a delete that removed nothing.
    const { data: rows, error } = await supabase
      .from("project_collaborators")
      .delete()
      .eq("id", data.id)
      .select("id");
    if (error) throw new Error(error.message);
    if (!rows?.length) throw new Error("Collaborator not found");
    return { ok: true };
  });

/** Pending invites addressed to the signed-in user's email. */
export const listMyInvites = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    const email = await verifiedMembershipEmail(userId);
    if (!email) return [];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("project_collaborators")
      .select("id, project_id, email, role, status, created_at")
      .eq("status", "pending")
      .eq("email", email);
    if (error) throw new Error(error.message);
    if (!rows?.length) return [];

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
    const { userId } = context;
    // Explicit invitee check: the row's email must match the caller's
    // verified email (RLS policy "Invitees accept their own invites"
    // agrees). The old code updated by id alone, so any signed-in user
    // could accept or revoke someone else's invite if RLS ever slipped.
    const email = await verifiedMembershipEmail(userId);
    if (!email) throw new Error("Invite not found");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("project_collaborators")
      .update(
        data.accept
          ? { status: "accepted", user_id: userId, accepted_at: new Date().toISOString() }
          : { status: "revoked" },
      )
      .eq("id", data.id)
      .eq("status", "pending")
      .eq("email", email)
      .select("id");
    if (error) throw new Error(error.message);
    if (!rows?.length) throw new Error("Invite not found");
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
