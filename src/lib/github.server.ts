const API = "https://api.github.com";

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
    body: { name, private: isPrivate, auto_init: true, description: "Built with Warp AI" },
  });
}

export function getRepo(token: string, fullName: string) {
  return gh<{ full_name: string; html_url: string; default_branch: string }>(
    token,
    `/repos/${fullName}`,
  );
}

async function fileSha(token: string, repo: string, path: string): Promise<string | null> {
  try {
    const f = await gh<{ sha: string }>(token, `/repos/${repo}/contents/${encodeURI(path)}`);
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
  await gh(token, `/repos/${repo}/contents/${encodeURI(path)}`, {
    method: "PUT",
    body: { message, content: toBase64(content), sha: sha ?? undefined },
  });
}

export async function readFile(token: string, repo: string, path: string) {
  try {
    const f = await gh<{ content: string; encoding: string }>(
      token,
      `/repos/${repo}/contents/${encodeURI(path)}`,
    );
    return f.content ? fromBase64(f.content) : null;
  } catch {
    return null;
  }
}
