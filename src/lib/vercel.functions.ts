import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * One-click publish to Vercel.
 *
 * OAuth integration flow: the user installs the Black Whole Vercel integration, we
 * exchange the code for a real access token, then deploy the project's real
 * files with the Vercel Deployments API and poll the REAL deployment state.
 */

export const getVercelConnection = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data } = await supabase
      .from("vercel_connections")
      .select("id, team_id, account_name, created_at")
      .eq("user_id", userId)
      .maybeSingle();
    return {
      connected: !!data,
      account: data?.account_name ?? null,
      configured: !!process.env["VERCEL_CLIENT_ID"] && !!process.env["VERCEL_CLIENT_SECRET"],
    };
  });

/** Creates a one-time state row and returns the real Vercel install URL. */
export const startVercelConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { origin: string }) => z.object({ origin: z.string().url() }).parse(d))
  .handler(async ({ data, context }) => {
    const clientId = process.env["VERCEL_CLIENT_ID"];
    if (!clientId) {
      return {
        ok: false as const,
        error: "Vercel OAuth is not configured yet (VERCEL_CLIENT_ID is missing).",
      };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const state = crypto.randomUUID();
    const { error } = await supabaseAdmin
      .from("vercel_oauth_states")
      .insert({ state, user_id: context.userId });
    if (error) return { ok: false as const, error: error.message };
    const redirect = `${data.origin.replace(/\/$/, "")}/api/public/vercel/callback`;
    const url = `https://vercel.com/integrations/${clientId}/new?state=${state}&redirect_uri=${encodeURIComponent(redirect)}`;
    return { ok: true as const, url };
  });

export const disconnectVercel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await supabase.from("vercel_connections").delete().eq("user_id", userId);
    return { ok: true };
  });

/** Deploys the project's real stored files and returns the real Vercel URL. */
export const deployToVercel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) =>
    z.object({ projectId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: conn } = await supabase
      .from("vercel_connections")
      .select("encrypted_token, team_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (!conn) return { ok: false as const, error: "Connect Vercel first." };

    const { data: project } = await supabase
      .from("projects")
      .select("id, name, slug, preview_html")
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!project) return { ok: false as const, error: "Project not found." };

    // Real project files, as stored by the builder.
    const { data: rows } = await supabase
      .from("messages")
      .select("parts, created_at")
      .eq("project_id", data.projectId)
      .eq("role", "file")
      .order("created_at", { ascending: false })
      .limit(200);

    type FileRow = { project_file?: { path?: string; content?: string; file_set_id?: string } };
    const all = (rows ?? [])
      .map((r) => (r.parts as FileRow | null)?.project_file)
      .filter((f): f is { path: string; content: string; file_set_id?: string } => !!f?.path);
    const newestSet = all[0]?.file_set_id;
    const files = (newestSet ? all.filter((f) => f.file_set_id === newestSet) : all).filter(
      (f, i, arr) => arr.findIndex((x) => x.path === f.path) === i,
    );

    const payloadFiles = files.length
      ? files.map((f) => ({ file: f.path, data: f.content ?? "" }))
      : project.preview_html
        ? [{ file: "index.html", data: project.preview_html }]
        : [];
    if (!payloadFiles.length) {
      return { ok: false as const, error: "This project has no files to deploy yet." };
    }

    const { decryptSecret } = await import("./provider-crypto.server");
    const token = decryptSecret(conn.encrypted_token);
    const teamQuery = conn.team_id ? `?teamId=${encodeURIComponent(conn.team_id)}` : "";

    const res = await fetch(`https://api.vercel.com/v13/deployments${teamQuery}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: (project.slug || project.name || "warp-site")
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, "-")
          .slice(0, 52),
        files: payloadFiles,
        target: "production",
        projectSettings: { framework: null },
      }),
    });
    const json = (await res.json()) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };
    if (!res.ok || !json.url) {
      return { ok: false as const, error: json.error?.message ?? `Vercel returned ${res.status}` };
    }

    await supabase
      .from("projects")
      .update({
        vercel_deployment_id: json.id ?? null,
        vercel_url: `https://${json.url}`,
        vercel_state: "BUILDING",
      })
      .eq("id", project.id)
      .eq("user_id", userId);

    return { ok: true as const, url: `https://${json.url}`, deploymentId: json.id };
  });

/** Polls the REAL deployment state from Vercel. */
export const vercelDeploymentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) =>
    z.object({ projectId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: project } = await supabase
      .from("projects")
      .select("vercel_deployment_id, vercel_url, vercel_state")
      .eq("id", data.projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!project?.vercel_deployment_id) return { state: null, url: null };

    const { data: conn } = await supabase
      .from("vercel_connections")
      .select("encrypted_token, team_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (!conn) return { state: project.vercel_state, url: project.vercel_url };

    const { decryptSecret } = await import("./provider-crypto.server");
    const token = decryptSecret(conn.encrypted_token);
    const teamQuery = conn.team_id ? `?teamId=${encodeURIComponent(conn.team_id)}` : "";
    const res = await fetch(
      `https://api.vercel.com/v13/deployments/${project.vercel_deployment_id}${teamQuery}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!res.ok) return { state: project.vercel_state, url: project.vercel_url };
    const json = (await res.json()) as { readyState?: string; url?: string };
    const state = json.readyState ?? project.vercel_state;
    await supabase
      .from("projects")
      .update({ vercel_state: state })
      .eq("id", data.projectId)
      .eq("user_id", userId);
    return { state, url: project.vercel_url ?? (json.url ? `https://${json.url}` : null) };
  });
