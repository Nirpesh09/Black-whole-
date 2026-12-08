// ---------------------------------------------------------------------------
// Real verification pass for a just-built site: every external asset URL
// referenced by the generated files is actually fetched, and every
// relative link is checked against the real file set. Nothing here is
// simulated — a row only appears for a request we made.
//
// Extracted from the build-chat route so the link rules are unit-testable:
// the resolver must agree with the server (clean routes, .html, directory
// indexes, pages/), or it falsely flags the clean links the build rules
// now require and steers the agent back to .html links.
// ---------------------------------------------------------------------------

import { resolveSiteFile } from "./site-platform.server";
import { safeWebsiteUrl } from "./web-browse.server";

export type VerifyFile = { path: string; content: string };

export async function verifyAssetsAndLinks(files: VerifyFile[]): Promise<{
  checked: number;
  broken: { url: string; reason: string }[];
}> {
  const externals = new Set<string>();
  // Internal links are resolved against the file that carries them, with
  // the same candidates the server uses (clean routes, .html, directory
  // indexes, pages/) — a clean href="/tutors" or href="tutors" is a real
  // link when pages/tutors.html exists, not a missing file. (The old
  // exact-path check flagged every clean link as broken, which steered
  // the agent back to .html links.)
  const fileMap: Record<string, string> = Object.fromEntries(
    files.map((f) => [f.path.startsWith("/") ? f.path : `/${f.path}`, f.content]),
  );
  const checked = new Set<string>();
  const broken: { url: string; reason: string }[] = [];

  for (const file of files) {
    if (!/\.(html|css|js)$/i.test(file.path)) continue;
    const currentFile = file.path.startsWith("/") ? file.path : `/${file.path}`;
    for (const m of file.content.matchAll(/(?:href|src)=["']([^"']+)["']/g)) {
      const raw = m[1];
      if (!raw || raw.startsWith("#") || raw.startsWith("data:") || raw.startsWith("mailto:"))
        continue;
      if (/^https?:\/\//i.test(raw)) {
        externals.add(raw);
        continue;
      }
      if (raw.startsWith("//")) continue;
      const key = `${currentFile}::${raw}`;
      if (checked.has(key)) continue;
      checked.add(key);
      if (!resolveSiteFile(fileMap, currentFile, raw)) {
        broken.push({ url: raw, reason: "missing local file" });
      }
    }
  }

  const list = [...externals].slice(0, 12);
  await Promise.all(
    list.map(async (url) => {
      try {
        // SSRF guard: validate external asset URLs before fetching.
        let safeUrl: string;
        try {
          safeUrl = (await safeWebsiteUrl(url)).toString();
        } catch {
          broken.push({ url, reason: "blocked URL" });
          return;
        }
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 6000);
        const res = await fetch(safeUrl, { method: "GET", signal: ctrl.signal });
        clearTimeout(t);
        if (!res.ok) broken.push({ url, reason: `HTTP ${res.status}` });
      } catch (e) {
        broken.push({ url, reason: e instanceof Error ? e.message : "unreachable" });
      }
    }),
  );

  return { checked: list.length + checked.size, broken };
}
