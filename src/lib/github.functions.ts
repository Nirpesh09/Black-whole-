import { linkedDestination } from "./automation-safety";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { FREE_PROJECT_LIMIT } from "@/lib/projects.functions";

// Repository bindings and outbound repository actions are owner decisions.
// Workspace editing alone does not confer repository permissions.
async function assertProjectOwner(
  supabase: SupabaseClient<Database>,
  projectId: string,
  userId: string,
): Promise<void> {
  const { data, error } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) throw new Error("Only the project owner can manage GitHub.");
}

type GithubBase = { repo: string; commit: string };
async function githubBase(
  db: SupabaseClient<Database>,
  projectId: string,
  userId: string,
  repo: string,
): Promise<GithubBase | null> {
  const { data, error } = await db
    .from("messages")
    .select("parts")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .eq("role", "file")
    .eq("parts->github_base->>repo", repo)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1);
  if (error) throw new Error("Could not verify your last GitHub sync.");
  const parts = data?.[0]?.parts as { github_base?: GithubBase } | undefined;
  return parts?.github_base ?? null;
}
async function saveGithubBase(
  db: SupabaseClient<Database>,
  projectId: string,
  userId: string,
  base: GithubBase,
) {
  const { error } = await db.from("messages").insert({
    project_id: projectId,
    user_id: userId,
    role: "file",
    content: null,
    parts: { github_base: base },
  });
  if (error)
    throw new Error(
      "GitHub updated, but its local sync checkpoint could not be saved. Pull before the next push.",
    );
}
function githubPreview(files: { path: string; content: string }[]) {
  return files.find((f) => f.path === "index.html")?.content ?? null;
}
async function storeGithubSource(
  db: SupabaseClient<Database>,
  projectId: string,
  userId: string,
  snapshot: { repo: string; commit: string; files: { path: string; content: string }[] },
) {
  const fileSetId = crypto.randomUUID();
  const rows = snapshot.files.map((f) => ({
    project_id: projectId,
    user_id: userId,
    role: "file",
    content: null,
    parts: {
      project_file: { file_set_id: fileSetId, path: f.path, content: f.content },
      github_base: { repo: snapshot.repo, commit: snapshot.commit },
    },
  }));
  // Insert one complete revision, retaining the preceding revisions for restore.
  const { error } = await db.from("messages").insert(rows);
  if (error)
    throw new Error(
      "Could not save the GitHub source revision. Existing project files were retained.",
    );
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
  const { data: keys } = (await supabaseAdmin
    .from("user_connector_keys")
    .select("github_token, github_username")
    .eq("user_id", userId)
    .maybeSingle()) as {
    data: { github_token: string | null; github_username: string | null } | null;
  };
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

/** Bind an existing repository without overwriting the local project or pushing. */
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
    await assertProjectOwner(context.supabase, data.projectId, context.userId);
    const { getRepo } = await import("@/lib/github.server");
    const repo = await getRepo(row.access_token, data.repo);
    const { error } = await context.supabase
      .from("projects")
      .update({ github_repo: repo.full_name, github_sync: false })
      .eq("user_id", context.userId)
      .eq("id", data.projectId);
    if (error) throw new Error("Could not link the repository.");
    return { repo: repo.full_name, url: repo.html_url, pulledHtml: null };
  });

export const setGithubSync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; autoSync: boolean }) =>
    z.object({ projectId: z.string().uuid(), autoSync: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertProjectOwner(context.supabase, data.projectId, context.userId);
    if (data.autoSync)
      throw new Error("GitHub sync is manual. Review your changes and choose Push.");
    const { error } = await context.supabase
      .from("projects")
      .update({ github_sync: false })
      .eq("user_id", context.userId)
      .eq("id", data.projectId);
    if (error) throw new Error("Could not save sync preferences.");
    return { autoSync: false };
  });

/** Publish one explicit, atomic non-force commit to the owner's linked repository. */
export const pushProjectToGithub = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      projectId: string;
      repo?: string;
      private?: boolean;
      files?: { path: string; content: string }[];
      confirmed?: boolean;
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
            .array(z.object({ path: z.string().min(1).max(500), content: z.string() }))
            .max(250)
            .optional(),
          confirmed: z.boolean().optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (data.confirmed !== true)
      throw new Error("Review and confirm an explicit GitHub push first.");
    const row = await tokenFor(context.userId);
    if (!row) throw new Error("Connect GitHub first");
    await assertProjectOwner(context.supabase, data.projectId, context.userId);
    const { data: project, error } = await context.supabase
      .from("projects")
      .select("id, name, github_repo, preview_html")
      .eq("user_id", context.userId)
      .eq("id", data.projectId)
      .maybeSingle();
    if (error || !project) throw new Error("Project not found");
    const { projectSource } = await import("./project-source.server");
    const { createRepo, githubHead, pushGithubSnapshot, validateGithubFiles } =
      await import("./github.server");
    const stored = await projectSource(context.supabase, data.projectId);
    const files = validateGithubFiles(
      stored.length
        ? stored
        : project.preview_html
          ? [{ path: "index.html", content: project.preview_html }]
          : [],
    );
    let full = linkedDestination(project.github_repo, data.repo);
    let expected: string;
    if (full) {
      const base = await githubBase(context.supabase, data.projectId, context.userId, full);
      if (!base)
        throw new Error(
          "No verified GitHub base. Pull and review the repository first, or open a pull request.",
        );
      expected = base.commit;
    } else {
      const name =
        (data.repo || project.name || "blackwhole-site")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 60) || "blackwhole-site";
      full = (await createRepo(row.access_token, name, data.private ?? true)).full_name;
      expected = (await githubHead(row.access_token, full)).commit;
      const bind = await context.supabase
        .from("projects")
        .update({ github_repo: full, github_sync: false })
        .eq("id", data.projectId)
        .eq("user_id", context.userId);
      if (bind.error)
        throw new Error(
          "Private repository created, but the local binding failed. Link it before syncing.",
        );
      await saveGithubBase(context.supabase, data.projectId, context.userId, {
        repo: full,
        commit: expected,
      });
    }
    const result = await pushGithubSnapshot(row.access_token, full, expected, files);
    await saveGithubBase(context.supabase, data.projectId, context.userId, {
      repo: result.repo,
      commit: result.commit,
    });
    const { error: syncError } = await context.supabase
      .from("projects")
      .update({
        github_repo: result.repo,
        github_sync: false,
        github_last_push_at: new Date().toISOString(),
      })
      .eq("user_id", context.userId)
      .eq("id", data.projectId);
    if (syncError)
      throw new Error("GitHub committed your source, but local sync status needs refreshing.");
    return {
      repo: result.repo,
      url: `https://github.com/${result.repo}`,
      pushed: files.length,
      commit: result.commit,
    };
  });

/** Pull a complete supported snapshot; keep the previous file revision intact. */
export const pullProjectFromGithub = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; confirmed?: boolean }) =>
    z.object({ projectId: z.string().uuid(), confirmed: z.boolean().optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    if (data.confirmed !== true)
      throw new Error("Confirm replacing the active project source before pulling.");
    const row = await tokenFor(context.userId);
    if (!row) throw new Error("Connect GitHub first");
    await assertProjectOwner(context.supabase, data.projectId, context.userId);
    const { data: project, error } = await context.supabase
      .from("projects")
      .select("github_repo")
      .eq("user_id", context.userId)
      .eq("id", data.projectId)
      .maybeSingle();
    if (error || !project?.github_repo)
      throw new Error("This project isn't linked to a repository yet");
    const { downloadRepoSnapshot } = await import("./github.server");
    const snapshot = await downloadRepoSnapshot(row.access_token, project.github_repo);
    await storeGithubSource(context.supabase, data.projectId, context.userId, snapshot);
    const html = githubPreview(snapshot.files);
    const { error: saveError } = await context.supabase
      .from("projects")
      .update({ preview_html: html, status: html ? "built" : "draft", github_sync: false })
      .eq("user_id", context.userId)
      .eq("id", data.projectId);
    if (saveError) throw new Error("Source revision saved, but preview status needs refreshing.");
    return {
      repo: snapshot.repo,
      html: html ?? "",
      files: snapshot.files.length,
      skipped: snapshot.skipped,
    };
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
      const { count, error: countError } = await context.supabase
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("user_id", context.userId);
      if (countError) throw new Error("Could not verify project capacity. Retry before importing.");
      if ((count ?? 0) >= FREE_PROJECT_LIMIT) {
        throw new Error("The Free plan includes up to 3 websites. Upgrade to Pro to create more.");
      }
    }

    const { downloadRepoSnapshot } = await import("@/lib/github.server");
    const snapshot = await downloadRepoSnapshot(row.access_token, data.repo);
    const html = githubPreview(snapshot.files);

    const { data: project, error } = await context.supabase
      .from("projects")
      .insert({
        user_id: context.userId,
        name: snapshot.repo.split("/")[1].slice(0, 60),
        prompt: `Existing source imported from GitHub repository ${snapshot.repo}. Read the stored project files and preserve the structure and stack; edit the existing source rather than starting over.`,
        status: html ? "built" : "draft",
        preview_html: html,
        github_repo: snapshot.repo,
        github_sync: false,
      })
      .select("id, name")
      .single();
    if (error) throw new Error(error.message);

    await storeGithubSource(context.supabase, project.id, context.userId, snapshot);
    return {
      projectId: project.id as string,
      name: project.name as string,
      files: snapshot.files.length,
      skipped: snapshot.skipped,
      branch: snapshot.branch,
    };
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
      throw new Error(
        "This GitHub connect request is no longer valid. Please try connecting again.",
      );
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
    const { error } = await supabaseAdmin.from("github_connections").upsert(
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
      confirmed?: boolean;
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
          confirmed: z.boolean().optional(),
          files: z
            .array(z.object({ path: z.string().min(1).max(200), content: z.string() }))
            .max(250)
            .optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (data.confirmed !== true) throw new Error("Confirm opening a pull request first.");
    const row = await tokenFor(context.userId);
    if (!row) throw new Error("Connect GitHub first");
    await assertProjectOwner(context.supabase, data.projectId, context.userId);

    const { data: project, error: pErr } = await context.supabase
      .from("projects")
      .select("id, name, github_repo, preview_html, published_html")
      .eq("user_id", context.userId)
      .eq("id", data.projectId)
      .maybeSingle();
    if (pErr) throw new Error(pErr.message);
    if (!project) throw new Error("Project not found");

    const {
      createRepo,
      createBranch,
      createPullRequest,
      validateGithubFiles,
      githubHead,
      pushGithubSnapshot,
    } = await import("@/lib/github.server");
    const { projectSource } = await import("./project-source.server");
    const stored = await projectSource(context.supabase, data.projectId);
    const files = validateGithubFiles(
      stored.length
        ? stored
        : project.preview_html
          ? [{ path: "index.html", content: project.preview_html }]
          : [],
    );
    let full = linkedDestination(project.github_repo, data.repo);
    if (!full) {
      const name =
        (data.repo || project.name || "blackwhole-site")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 60) || "blackwhole-site";
      full = (await createRepo(row.access_token, name, data.private ?? true)).full_name;
      const binding = await context.supabase
        .from("projects")
        .update({ github_repo: full, github_sync: false })
        .eq("id", data.projectId)
        .eq("user_id", context.userId);
      if (binding.error)
        throw new Error("Repository created but could not link it. Reconnect before syncing.");
    }
    // Always start a uniquely named review branch, never overwrite an existing PR branch.
    const syncBranch = `${SYNC_BRANCH}-${data.projectId}-${crypto.randomUUID().slice(0, 12)}`;
    await createBranch(row.access_token, full, syncBranch);
    const head = await githubHead(row.access_token, full, syncBranch);
    const result = await pushGithubSnapshot(row.access_token, full, head.commit, files, syncBranch);
    if (result.commit === head.commit)
      throw new Error("There are no source changes to open a pull request for.");
    const pr = await createPullRequest(
      row.access_token,
      full,
      syncBranch,
      `Black Whole sync: ${project.name}`,
      "Review this source revision before merging.",
    );
    const updated = false;
    return { repo: full, prNumber: pr.number, prUrl: pr.html_url, updated };
  });

/** List the open pull requests of the project's linked repository. */
export const listProjectPullRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const row = await tokenFor(context.userId);
    if (!row) return [];
    await assertProjectOwner(context.supabase, data.projectId, context.userId);
    const { data: project } = await context.supabase
      .from("projects")
      .select("github_repo")
      .eq("user_id", context.userId)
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
    await assertProjectOwner(context.supabase, data.projectId, context.userId);
    const { data: project } = await context.supabase
      .from("projects")
      .select("github_repo")
      .eq("user_id", context.userId)
      .eq("id", data.projectId)
      .maybeSingle();
    const repo = project?.github_repo as string | undefined;
    if (!repo) throw new Error("This project isn't linked to a repository yet");

    const { mergePullRequest } = await import("@/lib/github.server");
    const res = await mergePullRequest(
      row.access_token,
      repo,
      data.prNumber,
      `Black Whole: merge PR #${data.prNumber}`,
    );
    return { merged: res.merged, sha: res.sha };
  });
