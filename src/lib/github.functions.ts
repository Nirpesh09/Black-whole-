import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { FREE_PROJECT_LIMIT } from "@/lib/projects.functions";

/**
 * Throws "Project not found" unless the caller may touch this project:
 * the owner, or an accepted collaborator with an editor/admin role
 * (RLS policies "Collaborators read shared projects" /
 * "Editors update shared projects" agree). The old handlers selected or
 * updated by project id alone and relied on RLS only. Reads use
 * `editor: false`; mutations use `editor: true`.
 */
async function assertProjectAccess(
  supabase: SupabaseClient<Database>,
  projectId: string,
  userId: string,
  editor: boolean,
): Promise<void> {
  const { data: owned } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  if (owned) return;
  const { data: shared } = await supabase
    .from("project_collaborators")
    .select("role")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .eq("status", "accepted")
    .maybeSingle();
  const role = (shared as { role?: string } | null)?.role;
  if (!role) throw new Error("Project not found");
  if (editor && role !== "editor" && role !== "admin") {
    throw new Error("Project not found");
  }
}

async function tokenFor(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Check legacy github_connections table first
  const { data } = await supabaseAdmin
    .from("github_connections")
    .select("access_token, username, avatar_url")
    .eq("user_id", userId)
    .maybeSingle();
  if (data) {
    // Decrypt legacy github_connections token (handles plaintext transparently)
    const { decryptConnectorKey } = await import("./connector-crypto.server");
    const token = decryptConnectorKey(data.access_token);
    if (!token) return null;
    return {
      access_token: token,
      username: data.username,
      avatar_url: data.avatar_url,
    } as { access_token: string; username: string | null; avatar_url: string | null };
  }
  // Fall back to the new one-click connector storage (user_connector_keys)
  const { data: keys } = await supabaseAdmin
    .from("user_connector_keys")
    .select("github_token, github_username")
    .eq("user_id", userId)
    .maybeSingle() as { data: { github_token: string | null; github_username: string | null } | null };
  if (keys?.github_token) {
    // Decrypt connector key (handles legacy plaintext transparently)
    const { decryptConnectorKey } = await import("./connector-crypto.server");
    const token = decryptConnectorKey(keys.github_token);
    if (!token) return null;
    return {
      access_token: token,
      username: keys.github_username,
      avatar_url: null,
    };
  }
  return null;
}

export const githubStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // The status lookup used to hang forever when the auth or DB call stalled,
    // leaving Settings stuck on "Checking connection…". Bound it: if the
    // lookup does not settle in 8s, report a timeout instead of hanging.
    // The underlying hang still needs a Lovable server-log check to pin down
    // (which hop — getClaims, the github_connections read, or the
    // user_connector_keys fallback — never settles).
    try {
      const row = await Promise.race([
        tokenFor(context.userId),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("github-status-timeout")), 8_000),
        ),
      ]);
      return {
        connected: !!row,
        username: row?.username ?? null,
        avatarUrl: row?.avatar_url ?? null,
        timedOut: false,
      };
    } catch (err) {
      const timedOut = err instanceof Error && err.message === "github-status-timeout";
      if (!timedOut) console.error("[githubStatus] lookup failed", err);
      return { connected: false, username: null, avatarUrl: null, timedOut };
    }
  });

export const connectGithub = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { token: string }) =>
    z.object({ token: z.string().min(20).max(500) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { githubUser } = await import("@/lib/github.server");
    const user = await githubUser(data.token);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { encryptConnectorKey } = await import("./connector-crypto.server");
    const { error } = await supabaseAdmin.from("github_connections").upsert(
      {
        user_id: context.userId,
        access_token: encryptConnectorKey(data.token),
        username: user.login,
        avatar_url: user.avatar_url,
      },
      { onConflict: "user_id" },
    );
    if (error) throw new Error(error.message);
    return { connected: true, username: user.login, avatarUrl: user.avatar_url };
  });

export const disconnectGithub = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("github_connections").delete().eq("user_id", context.userId);
    // Also clear the new connector storage so no stale token remains.
    await supabaseAdmin
      .from("user_connector_keys")
      .update({ github_token: null, github_username: null })
      .eq("user_id", context.userId);
    return { connected: false };
  });

export const listGithubRepos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const row = await tokenFor(context.userId);
    if (!row) return [];
    const { listRepos } = await import("@/lib/github.server");
    const repos = await listRepos(row.access_token);
    return repos.map((r) => ({ fullName: r.full_name, private: r.private, url: r.html_url }));
  });

/** Link an existing repo (pull) — the project is then automatically connected. */
export const linkGithubRepo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; repo: string; autoSync?: boolean }) =>
    z
      .object({
        projectId: z.string().uuid(),
        repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
        autoSync: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const row = await tokenFor(context.userId);
    if (!row) throw new Error("Connect GitHub first");
    await assertProjectAccess(context.supabase, data.projectId, context.userId, true);
    const { getRepo, readFile } = await import("@/lib/github.server");
    const repo = await getRepo(row.access_token, data.repo);
    const html = await readFile(row.access_token, data.repo, "index.html");

    const update = {
      github_repo: repo.full_name,
      github_sync: data.autoSync ?? true,
      ...(html ? { preview_html: html } : {}),
    };

    // Access already proven by assertProjectAccess above (owner or
    // editor-collaborator); RLS scopes the write. No user_id filter here
    // — one would silently no-op for editor-collaborators.
    const { error } = await context.supabase
      .from("projects")
      .update(update)
      .eq("id", data.projectId);
    if (error) throw new Error(error.message);
    return { repo: repo.full_name, url: repo.html_url, pulledHtml: html };
  });

export const setGithubSync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; autoSync: boolean }) =>
    z.object({ projectId: z.string().uuid(), autoSync: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertProjectAccess(context.supabase, data.projectId, context.userId, true);
    const { error } = await context.supabase
      .from("projects")
      .update({ github_sync: data.autoSync })
      .eq("id", data.projectId);
    if (error) throw new Error(error.message);
    return { autoSync: data.autoSync };
  });

/** Create the repo if needed, then push the project's files. */
export const pushProjectToGithub = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      projectId: string;
      repo?: string;
      private?: boolean;
      files?: { path: string; content: string }[];
    }) =>
      z
        .object({
          projectId: z.string().uuid(),
          repo: z
            .string()
            .regex(/^[\w.-]+(\/[\w.-]+)?$/)
            .optional(),
          private: z.boolean().optional(),
          files: z
            .array(z.object({ path: z.string().min(1).max(200), content: z.string() }))
            .max(60)
            .optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const row = await tokenFor(context.userId);
    if (!row) throw new Error("Connect GitHub first");
    await assertProjectAccess(context.supabase, data.projectId, context.userId, true);

    const { data: project, error: pErr } = await context.supabase
      .from("projects")
      .select("id, name, github_repo, preview_html, published_html")
      .eq("id", data.projectId)
      .maybeSingle();
    if (pErr) throw new Error(pErr.message);
    if (!project) throw new Error("Project not found");

    const { createRepo, getRepo, putFile } = await import("@/lib/github.server");

    let full = project.github_repo as string | null;
    const requested = data.repo?.trim();
    if (requested?.includes("/")) {
      full = (await getRepo(row.access_token, requested)).full_name;
    } else if (!full) {
      const name =
        (requested || project.name || "warp-site")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 60) || "warp-site";
      full = (await createRepo(row.access_token, name, data.private ?? false)).full_name;
    }

    const html = (project.published_html || project.preview_html || "") as string;
    const files = data.files?.length
      ? data.files
      : html
        ? [{ path: "index.html", content: html }]
        : [];
    if (!files.length) throw new Error("Nothing to push yet — build your site first");

    const stamp = new Date().toISOString();
    for (const f of files) {
      const path = f.path.replace(/^\/+/, "");
      await putFile(row.access_token, full, path, f.content, `Black Whole sync ${stamp}`);
    }
    await putFile(
      row.access_token,
      full,
      "README.md",
      `# ${project.name}\n\nBuilt with [Black Whole](https://blackwhole.online). Last sync: ${stamp}\n`,
      `Black Whole sync ${stamp}`,
    );

    await context.supabase
      .from("projects")
      .update({ github_repo: full, github_last_push_at: stamp })
      .eq("id", data.projectId);

    return { repo: full, url: `https://github.com/${full}`, pushed: files.length + 1 };
  });

export const pullProjectFromGithub = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) =>
    z.object({ projectId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const row = await tokenFor(context.userId);
    if (!row) throw new Error("Connect GitHub first");
    await assertProjectAccess(context.supabase, data.projectId, context.userId, true);
    const { data: project } = await context.supabase
      .from("projects")
      .select("github_repo")
      .eq("id", data.projectId)
      .maybeSingle();
    const repo = project?.github_repo as string | undefined;
    if (!repo) throw new Error("This project isn't linked to a repository yet");
    const { readFile } = await import("@/lib/github.server");
    const html = await readFile(row.access_token, repo, "index.html");
    if (!html) throw new Error("No index.html found in the repository");
    await context.supabase.from("projects").update({ preview_html: html }).eq("id", data.projectId);
    return { repo, html };
  });

/**
 * One-click import: pull a whole repository into a brand-new Black Whole project.
 * No questions asked — the repo is downloaded, stored as project files and linked.
 */
export const importGithubRepo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { repo: string }) =>
    z.object({ repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const row = await tokenFor(context.userId);
    if (!row) throw new Error("Connect GitHub first");

    // Free-plan limit (audit 3.4): same 3-website cap as createProject,
    // enforced before the download so a capped import fails fast.
    const { resolveIdentity } = await import("@/lib/identity.server");
    const identity = await resolveIdentity(context.userId).catch(() => null);
    if ((identity?.plan ?? "free") === "free") {
      const { count } = await context.supabase
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("user_id", context.userId);
      if ((count ?? 0) >= FREE_PROJECT_LIMIT) {
        throw new Error(
          "The Free plan includes up to 3 websites. Upgrade to Pro to create more.",
        );
      }
    }

    const { downloadRepo } = await import("@/lib/github.server");
    const files = await downloadRepo(row.access_token, data.repo);
    if (!files.length) throw new Error("No importable files found in that repository");

    const indexFile =
      files.find((f) => f.path.toLowerCase() === "index.html") ??
      files.find((f) => /\.html?$/i.test(f.path));

    const { data: project, error } = await context.supabase
      .from("projects")
      .insert({
        user_id: context.userId,
        name: data.repo.split("/")[1].slice(0, 120),
        prompt: `Imported from GitHub repository ${data.repo}`,
        status: indexFile ? "built" : "draft",
        preview_html: indexFile?.content ?? null,
        github_repo: data.repo,
        github_sync: true,
      })
      .select("id, name")
      .single();
    if (error) throw new Error(error.message);

    const fileSetId = crypto.randomUUID();
    const rows = files.map((f) => ({
      project_id: project.id,
      user_id: context.userId,
      role: "file",
      content: null,
      parts: { project_file: { file_set_id: fileSetId, path: f.path, content: f.content } },
    }));
    const { error: fErr } = await context.supabase.from("messages").insert(rows);
    if (fErr) throw new Error(fErr.message);

    return { projectId: project.id as string, name: project.name as string, files: files.length };
  });

// ---------------------------------------------------------------------------
// One-click OAuth connect (no personal access token pasting).
// Requires the GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET secrets and a GitHub
// OAuth App whose callback URL is https://blackwhole.online/auth/github.
// ---------------------------------------------------------------------------

function githubOAuthEnv() {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId) {
    throw new Error(
      "GitHub one-click connect is not configured yet — ask the team to add the GITHUB_CLIENT_ID secret.",
    );
  }
  return { clientId, clientSecret };
}

function githubCallbackUrl() {
  return process.env.GITHUB_OAUTH_CALLBACK_URL || "https://blackwhole.online/auth/github";
}

/** Start the OAuth flow: returns the GitHub authorize URL to redirect to. */
export const beginGithubOAuth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { clientId } = githubOAuthEnv();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // One active state per user; replace any stale one.
    await supabaseAdmin.from("github_oauth_states").delete().eq("user_id", context.userId);
    const state = `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
    const { error } = await supabaseAdmin
      .from("github_oauth_states")
      .insert({ user_id: context.userId, state });
    if (error) throw new Error(error.message);

    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", githubCallbackUrl());
    url.searchParams.set("scope", "repo");
    url.searchParams.set("state", state);
    return { url: url.toString() };
  });

/** Finish the OAuth flow: verify state, exchange the code, store the token. */
export const completeGithubOAuth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { code: string; state: string }) =>
    z
      .object({
        code: z.string().min(10).max(600),
        state: z.string().min(10).max(200),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { clientId, clientSecret } = githubOAuthEnv();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Verify and consume the CSRF state in one go.
    const { data: stateRow } = await supabaseAdmin
      .from("github_oauth_states")
      .select("id")
      .eq("user_id", context.userId)
      .eq("state", data.state)
      .maybeSingle();
    if (!stateRow) {
      throw new Error("This GitHub connect request is no longer valid. Please try connecting again.");
    }
    await supabaseAdmin.from("github_oauth_states").delete().eq("user_id", context.userId);

    // Exchange the authorization code for an access token.
    const res = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code: data.code,
        redirect_uri: githubCallbackUrl(),
      }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      error_description?: string;
    };
    const token = payload.access_token;
    if (!token) {
      throw new Error(
        payload.error_description || "GitHub did not return an access token. Please try again.",
      );
    }

    const { githubUser } = await import("@/lib/github.server");
    const user = await githubUser(token);
    const { encryptConnectorKey } = await import("./connector-crypto.server");
    const { error } = await supabaseAdmin
      .from("github_connections")
      .upsert(
        {
          user_id: context.userId,
          access_token: encryptConnectorKey(token),
          username: user.login,
          avatar_url: user.avatar_url,
        },
        { onConflict: "user_id" },
      );
    if (error) throw new Error(error.message);
    return { connected: true, username: user.login, avatarUrl: user.avatar_url };
  });

/** The single long-lived sync branch every project's pull requests come from. */
const SYNC_BRANCH = "black-hole/sync";

/**
 * Resolve the project's repository the same way pushProjectToGithub does
 * (use the linked repo, or create a fresh one), commit the project's files to
 * the sync branch and open a pull request from it. If a PR from that branch is
 * already open, the new commits land in it and the existing PR is returned.
 */
export const openProjectPullRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      projectId: string;
      repo?: string;
      private?: boolean;
      files?: { path: string; content: string }[];
    }) =>
      z
        .object({
          projectId: z.string().uuid(),
          repo: z
            .string()
            .regex(/^[\w.-]+(\/[\w.-]+)?$/)
            .optional(),
          private: z.boolean().optional(),
          files: z
            .array(z.object({ path: z.string().min(1).max(200), content: z.string() }))
            .max(60)
            .optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const row = await tokenFor(context.userId);
    if (!row) throw new Error("Connect GitHub first");
    await assertProjectAccess(context.supabase, data.projectId, context.userId, true);

    const { data: project, error: pErr } = await context.supabase
      .from("projects")
      .select("id, name, github_repo, preview_html, published_html")
      .eq("id", data.projectId)
      .maybeSingle();
    if (pErr) throw new Error(pErr.message);
    if (!project) throw new Error("Project not found");

    const { createRepo, getRepo, createBranch, putFileOnBranch, createPullRequest, listPullRequests } =
      await import("@/lib/github.server");

    let full = project.github_repo as string | null;
    const requested = data.repo?.trim();
    if (requested?.includes("/")) {
      full = (await getRepo(row.access_token, requested)).full_name;
    } else if (!full) {
      const name =
        (requested || project.name || "warp-site")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 60) || "warp-site";
      full = (await createRepo(row.access_token, name, data.private ?? false)).full_name;
    }

    const html = (project.published_html || project.preview_html || "") as string;
    const files = data.files?.length
      ? data.files
      : html
        ? [{ path: "index.html", content: html }]
        : [];
    if (!files.length) throw new Error("Nothing to push yet — build your site first");

    const stamp = new Date().toISOString();
    await createBranch(row.access_token, full, SYNC_BRANCH);
    for (const f of files) {
      await putFileOnBranch(
        row.access_token,
        full,
        SYNC_BRANCH,
        f.path.replace(/^\/+/, ""),
        f.content,
        `Black Whole sync ${stamp}`,
      );
    }
    await putFileOnBranch(
      row.access_token,
      full,
      SYNC_BRANCH,
      "README.md",
      `# ${project.name}\n\nBuilt with [Black Whole](https://blackwhole.online). Last sync: ${stamp}\n`,
      `Black Whole sync ${stamp}`,
    );

    await context.supabase
      .from("projects")
      .update({ github_repo: full })
      .eq("id", data.projectId);

    let pr: { number: number; html_url: string };
    let updated = false;
    try {
      const created = await createPullRequest(
        row.access_token,
        full,
        SYNC_BRANCH,
        `Black Whole sync: ${project.name}`,
        `Latest Black Whole sync: ${stamp}`,
      );
      pr = { number: created.number, html_url: created.html_url };
    } catch {
      const open = await listPullRequests(row.access_token, full);
      const existing = open.find((p) => p.head?.ref === SYNC_BRANCH);
      if (!existing) throw new Error("Could not open the pull request");
      pr = { number: existing.number, html_url: existing.html_url };
      updated = true;
    }

    return { repo: full, prNumber: pr.number, prUrl: pr.html_url, updated };
  });

/** List the open pull requests of the project's linked repository. */
export const listProjectPullRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) =>
    z.object({ projectId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const row = await tokenFor(context.userId);
    if (!row) return [];
    await assertProjectAccess(context.supabase, data.projectId, context.userId, false);
    const { data: project } = await context.supabase
      .from("projects")
      .select("github_repo")
      .eq("id", data.projectId)
      .maybeSingle();
    const repo = project?.github_repo as string | undefined;
    if (!repo) return [];
    const { listPullRequests } = await import("@/lib/github.server");
    const prs = await listPullRequests(row.access_token, repo);
    return prs.map((p) => ({
      number: p.number,
      title: p.title,
      url: p.html_url,
      author: p.user?.login ?? "",
      branch: p.head?.ref ?? "",
    }));
  });

/** Merge one of the project's open pull requests and clean up its branch. */
export const mergeProjectPullRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; prNumber: number; branch?: string }) =>
    z
      .object({
        projectId: z.string().uuid(),
        prNumber: z.number().int().positive(),
        branch: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const row = await tokenFor(context.userId);
    if (!row) throw new Error("Connect GitHub first");
    await assertProjectAccess(context.supabase, data.projectId, context.userId, true);
    const { data: project } = await context.supabase
      .from("projects")
      .select("github_repo")
      .eq("id", data.projectId)
      .maybeSingle();
    const repo = project?.github_repo as string | undefined;
    if (!repo) throw new Error("This project isn't linked to a repository yet");

    const { mergePullRequest, deleteBranch } = await import("@/lib/github.server");
    const res = await mergePullRequest(
      row.access_token,
      repo,
      data.prNumber,
      `Black Whole: merge PR #${data.prNumber}`,
    );
    if (data.branch) await deleteBranch(row.access_token, repo, data.branch);
    return { merged: res.merged, sha: res.sha };
  });
