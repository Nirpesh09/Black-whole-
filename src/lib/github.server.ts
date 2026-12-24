const API = "https://api.github.com";

export function repoName(value: string): string {
  if (
    !/^[a-z0-9](?:[a-z0-9-]{0,38})\/[a-z0-9_.-]{1,100}$/i.test(value) ||
    /^\.{1,2}$/.test(value.split("/")[1])
  )
    throw new Error("Invalid GitHub repository");
  return value;
}

export function repoFile(value: string): string {
  const parts = value.split("/");
  if (
    parts.some(
      (p) =>
        !p || p === "." || p === ".." || p.includes("\\") || p.includes(String.fromCharCode(0)),
    )
  ) {
    throw new Error("Invalid GitHub file path");
  }
  return parts.map(encodeURIComponent).join("/");
}

export type GithubUser = { login: string; avatar_url: string };

async function gh<T>(
  token: string,
  path: string,
  init?: { method?: string; body?: unknown },
): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "warp-ai",
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`GitHub ${res.status}: ${text.slice(0, 400)}`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

export function githubUser(token: string) {
  return gh<GithubUser>(token, "/user");
}

export function listRepos(token: string) {
  return gh<{ full_name: string; private: boolean; html_url: string; default_branch: string }[]>(
    token,
    "/user/repos?per_page=100&sort=updated",
  );
}

export function createRepo(token: string, name: string, isPrivate: boolean) {
  return gh<{ full_name: string; html_url: string; default_branch: string }>(token, "/user/repos", {
    method: "POST",
    body: { name, private: isPrivate, auto_init: true, description: "Built with Black Whole" },
  });
}

export function getRepo(token: string, fullName: string) {
  return gh<{ full_name: string; html_url: string; default_branch: string }>(
    token,
    `/repos/${repoName(fullName)}`,
  );
}

async function fileSha(token: string, repo: string, path: string): Promise<string | null> {
  try {
    const f = await gh<{ sha: string }>(
      token,
      `/repos/${repoName(repo)}/contents/${repoFile(path)}`,
    );
    return f.sha ?? null;
  } catch {
    return null;
  }
}

/** Encode UTF-8 content to base64 without relying on Node Buffer. */
function toBase64(input: string) {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(input: string) {
  const binary = atob(input.replace(/\n/g, ""));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export async function putFile(
  token: string,
  repo: string,
  path: string,
  content: string,
  message: string,
) {
  const sha = await fileSha(token, repo, path);
  await gh(token, `/repos/${repoName(repo)}/contents/${repoFile(path)}`, {
    method: "PUT",
    body: { message, content: toBase64(content), sha: sha ?? undefined },
  });
}

export async function readFile(token: string, repo: string, path: string) {
  try {
    const f = await gh<{ content: string; encoding: string }>(
      token,
      `/repos/${repoName(repo)}/contents/${repoFile(path)}`,
    );
    return f.content ? fromBase64(f.content) : null;
  } catch {
    return null;
  }
}

const IMPORTABLE = /\.(html?|css|m?js|jsx|ts|tsx|json|md|txt|svg|xml)$/i;

/** List the importable text files of a repo's default branch. */
export async function listRepoFiles(token: string, fullName: string, max = 60) {
  const repo = await getRepo(token, fullName);
  const tree = await gh<{ tree: { path: string; type: string; size?: number }[] }>(
    token,
    `/repos/${repoName(fullName)}/git/trees/${encodeURIComponent(repo.default_branch)}?recursive=1`,
  );
  return (tree.tree ?? [])
    .filter(
      (n) =>
        n.type === "blob" &&
        IMPORTABLE.test(n.path) &&
        !n.path.startsWith(".") &&
        !n.path.startsWith("node_modules/") &&
        (n.size ?? 0) < 400_000,
    )
    .slice(0, max)
    .map((n) => n.path);
}

/** Download every importable file of a repo as { path, content }. */
export async function downloadRepo(token: string, fullName: string) {
  const paths = await listRepoFiles(token, fullName);
  const out: { path: string; content: string }[] = [];
  for (const path of paths) {
    const content = await readFile(token, fullName, path);
    if (typeof content === "string") out.push({ path, content });
  }
  return out;
}

// --------------------------------------------------------- branches + PRs --

export type GithubPullRequest = {
  number: number;
  title: string;
  html_url: string;
  user: { login: string } | null;
  head: { ref: string } | null;
};

/**
 * Create a branch off the repo's default branch. A 422 ("reference already
 * exists") is not an error — the caller simply reuses the existing branch.
 */
export async function createBranch(token: string, repo: string, branch: string) {
  const info = await getRepo(token, repo);
  const ref = await gh<{ object: { sha: string } }>(
    token,
    `/repos/${repoName(repo)}/git/ref/heads/${encodeURIComponent(info.default_branch)}`,
  );
  try {
    await gh(token, `/repos/${repoName(repo)}/git/refs`, {
      method: "POST",
      body: { ref: `refs/heads/${branch}`, sha: ref.object.sha },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (!msg.includes("422")) throw err;
  }
  return branch;
}

async function fileShaOnBranch(
  token: string,
  repo: string,
  branch: string,
  path: string,
): Promise<string | null> {
  try {
    const f = await gh<{ sha: string }>(
      token,
      `/repos/${repoName(repo)}/contents/${repoFile(path)}?ref=${encodeURIComponent(branch)}`,
    );
    return f.sha ?? null;
  } catch {
    return null;
  }
}

/** Commit a single file to a branch (creates or updates it there). */
export async function putFileOnBranch(
  token: string,
  repo: string,
  branch: string,
  path: string,
  content: string,
  message: string,
) {
  const sha = await fileShaOnBranch(token, repo, branch, path);
  await gh(token, `/repos/${repoName(repo)}/contents/${repoFile(path)}`, {
    method: "PUT",
    body: { message, content: toBase64(content), sha: sha ?? undefined, branch },
  });
}

/** Open a pull request from `head` into the repo's default branch. */
export function createPullRequest(
  token: string,
  repo: string,
  head: string,
  title: string,
  body: string,
) {
  return getRepo(token, repo).then((info) =>
    gh<GithubPullRequest>(token, `/repos/${repoName(repo)}/pulls`, {
      method: "POST",
      body: { title, body, head, base: info.default_branch },
    }),
  );
}

/** List the open pull requests of a repo (newest first). */
export function listPullRequests(token: string, repo: string) {
  return gh<GithubPullRequest[]>(token, `/repos/${repoName(repo)}/pulls?state=open&per_page=20`);
}

/** Merge a pull request. */
export function mergePullRequest(
  token: string,
  repo: string,
  pullNumber: number,
  commitTitle: string,
) {
  return gh<{ merged: boolean; sha: string }>(
    token,
    `/repos/${repoName(repo)}/pulls/${pullNumber}/merge`,
    {
      method: "PUT",
      body: { merge_method: "squash", commit_title: commitTitle },
    },
  );
}

/** Delete a branch ref. Failing because it is already gone is fine. */
export async function deleteBranch(token: string, repo: string, branch: string) {
  try {
    await gh(token, `/repos/${repoName(repo)}/git/refs/heads/${encodeURIComponent(branch)}`, {
      method: "DELETE",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (!msg.includes("422")) throw err;
  }
}
