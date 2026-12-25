const API = "https://api.github.com";
export const GITHUB_MAX_FILES = 250;
export const GITHUB_MAX_FILE_BYTES = 500_000;
export const GITHUB_MAX_TOTAL_BYTES = 4_000_000;
export type GithubFile = { path: string; content: string };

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
    redirect: "error",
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
    throw new Error(`GitHub request failed (${res.status})`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

export function githubUser(token: string) {
  return gh<GithubUser>(token, "/user");
}

export async function listRepos(token: string) {
  type Repo = { full_name: string; private: boolean; html_url: string; default_branch: string };
  const result: Repo[] = [];
  for (let page = 1; page <= 5; page++) {
    const batch = await gh<Repo[]>(token, `/user/repos?per_page=100&sort=updated&page=${page}`);
    result.push(...batch);
    if (batch.length < 100) break;
  }
  return result;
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

const IMPORTABLE =
  /\.(html?|css|scss|sass|less|m?js|cjs|jsx|ts|tsx|json|md|mdx|txt|svg|xml|yml|yaml|toml|sql|py|rb|php|sh|go|rs|java|kt|svelte|vue|astro|graphql|gql|lock)$/i;

export function githubSourcePath(path: string): boolean {
  const parts = path.split("/");
  if (
    parts.some((p) => !p || p === "." || p === ".." || p.includes("\\") || p.includes("\0")) ||
    parts.some((p) =>
      /^(?:\.git|\.github|node_modules|dist|build|coverage|\.next|\.cache|vendor)$/i.test(p),
    ) ||
    parts.some((p) =>
      /^\.env(?:\.|$)|^(?:\.npmrc|\.pypirc|credentials(?:\..*)?|secrets(?:\..*)?)$/i.test(p),
    )
  )
    return false;
  const leaf = parts[parts.length - 1];
  return (
    IMPORTABLE.test(leaf) ||
    /^(?:Dockerfile|Makefile|LICENSE|\.gitignore|\.editorconfig)$/i.test(leaf)
  );
}

export function validateGithubFiles(files: GithubFile[]): GithubFile[] {
  if (!files.length || files.length > GITHUB_MAX_FILES)
    throw new Error("Repository exceeds the supported source-file limit.");
  const paths = new Set<string>();
  let bytes = 0;
  const encoder = new TextEncoder();
  for (const file of files) {
    repoFile(file.path);
    if (!githubSourcePath(file.path) || paths.has(file.path))
      throw new Error("Unsupported, sensitive, or duplicate source path. No files were pushed.");
    paths.add(file.path);
    const size = encoder.encode(file.content).length;
    bytes += size;
    if (size > GITHUB_MAX_FILE_BYTES || bytes > GITHUB_MAX_TOTAL_BYTES)
      throw new Error("Repository exceeds the supported source-size limit. No files were pushed.");
  }
  return files;
}

type GithubTreeEntry = { path: string; type: string; mode?: string; size?: number; sha: string };
export async function githubHead(token: string, fullName: string, branch?: string) {
  const repo = await getRepo(token, fullName);
  const refName = branch ?? repo.default_branch;
  const ref = await gh<{ object: { sha: string } }>(
    token,
    `/repos/${repoName(repo.full_name)}/git/ref/heads/${encodeURIComponent(refName)}`,
  );
  return { repo: repo.full_name, branch: refName, commit: ref.object.sha };
}

async function githubSourceTree(token: string, fullName: string) {
  const head = await githubHead(token, fullName);
  const commit = await gh<{ tree: { sha: string } }>(
    token,
    `/repos/${repoName(head.repo)}/git/commits/${encodeURIComponent(head.commit)}`,
  );
  const tree = await gh<{ truncated?: boolean; tree: GithubTreeEntry[] }>(
    token,
    `/repos/${repoName(head.repo)}/git/trees/${encodeURIComponent(commit.tree.sha)}?recursive=1`,
  );
  if (tree.truncated)
    throw new Error("GitHub returned a truncated repository tree. Import stopped.");
  const blobs = (tree.tree ?? []).filter((n) => n.type === "blob" || n.type === "commit");
  const entries = blobs.filter(
    (n) =>
      n.type === "blob" && (!n.mode || /^100(?:644|755)$/.test(n.mode)) && githubSourcePath(n.path),
  );
  const skipped = blobs.length - entries.length;
  return { ...head, tree: commit.tree.sha, entries, skipped };
}

/** Read-only agent browsing remains bounded. Import uses the entire supported snapshot. */
export async function listRepoFiles(token: string, fullName: string, max = 60) {
  const snapshot = await githubSourceTree(token, fullName);
  return snapshot.entries.slice(0, max).map((n) => n.path);
}

/** Import the complete supported source snapshot pinned to one immutable commit. */
export async function downloadRepoSnapshot(token: string, fullName: string) {
  const snapshot = await githubSourceTree(token, fullName);
  if (!snapshot.entries.length)
    throw new Error("No supported source files found in this repository.");
  if (
    snapshot.entries.length > GITHUB_MAX_FILES ||
    snapshot.entries.some((e) => (e.size ?? 0) > GITHUB_MAX_FILE_BYTES) ||
    snapshot.entries.reduce((sum, e) => sum + (e.size ?? 0), 0) > GITHUB_MAX_TOTAL_BYTES
  )
    throw new Error(
      "Repository exceeds the supported source import size. No partial project was created.",
    );
  const files: GithubFile[] = [];
  // Limit concurrency and pin each read to its tree blob, not a mutable branch.
  for (let i = 0; i < snapshot.entries.length; i += 8) {
    const page = await Promise.all(
      snapshot.entries.slice(i, i + 8).map(async (entry) => {
        const data = await gh<{ encoding: string; content: string }>(
          token,
          `/repos/${repoName(snapshot.repo)}/git/blobs/${encodeURIComponent(entry.sha)}`,
        );
        if (data.encoding !== "base64" || typeof data.content !== "string")
          throw new Error("A repository source file could not be read. Import stopped.");
        const bytes = Uint8Array.from(atob(data.content.replace(/\n/g, "")), (c) =>
          c.charCodeAt(0),
        );
        let content: string;
        try {
          content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        } catch {
          throw new Error("A source file is not valid UTF-8. Import stopped.");
        }
        if (content.includes("\0"))
          throw new Error("Binary content was found in a source file. Import stopped.");
        return { path: entry.path, content };
      }),
    );
    files.push(...page);
  }
  return {
    repo: snapshot.repo,
    branch: snapshot.branch,
    commit: snapshot.commit,
    skipped: snapshot.skipped,
    files: validateGithubFiles(files),
  };
}
export async function downloadRepo(token: string, fullName: string) {
  return (await downloadRepoSnapshot(token, fullName)).files;
}

/** Atomic non-force update preserves all unmodified files, including README and binary assets. */
export async function pushGithubSnapshot(
  token: string,
  fullName: string,
  expectedCommit: string,
  inputFiles: GithubFile[],
  branch?: string,
) {
  const files = validateGithubFiles(inputFiles);
  const head = await githubHead(token, fullName, branch);
  if (head.commit !== expectedCommit)
    throw new Error(
      "GitHub changed since your last sync. Pull the latest revision before pushing.",
    );
  const parent = await gh<{ tree: { sha: string } }>(
    token,
    `/repos/${repoName(head.repo)}/git/commits/${encodeURIComponent(head.commit)}`,
  );
  // Preserve executable modes of existing source files; avoid replacing symlinks.
  const oldTree = await gh<{ truncated?: boolean; tree: GithubTreeEntry[] }>(
    token,
    `/repos/${repoName(head.repo)}/git/trees/${encodeURIComponent(parent.tree.sha)}?recursive=1`,
  );
  if (oldTree.truncated) throw new Error("Cannot safely sync a truncated repository tree.");
  const old = new Map(oldTree.tree.map((entry) => [entry.path, entry]));
  const treeEntries = files.map(({ path, content }) => {
    for (const parent of path
      .split("/")
      .slice(0, -1)
      .map((_, i, all) => all.slice(0, i + 1).join("/"))) {
      if (old.has(parent) && old.get(parent)?.type !== "tree")
        throw new Error("Cannot overwrite an existing non-directory path.");
    }
    const entry = old.get(path);
    if (entry && (entry.type !== "blob" || !/^100(?:644|755)$/.test(entry.mode ?? "")))
      throw new Error("Cannot overwrite a non-regular repository entry.");
    return { path, mode: entry?.mode ?? "100644", type: "blob", content };
  });
  const tree = await gh<{ sha: string }>(token, `/repos/${repoName(head.repo)}/git/trees`, {
    method: "POST",
    body: { base_tree: parent.tree.sha, tree: treeEntries },
  });
  if (tree.sha === parent.tree.sha) return head;
  const next = await gh<{ sha: string }>(token, `/repos/${repoName(head.repo)}/git/commits`, {
    method: "POST",
    body: { message: "Black Whole source sync", tree: tree.sha, parents: [head.commit] },
  });
  // GitHub rejects non-fast-forward updates if the branch advanced in the meantime.
  await gh(
    token,
    `/repos/${repoName(head.repo)}/git/refs/heads/${encodeURIComponent(head.branch)}`,
    {
      method: "PATCH",
      body: { sha: next.sha, force: false },
    },
  );
  return { ...head, commit: next.sha };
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
