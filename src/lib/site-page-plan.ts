import { requestedContent } from "./dashboard-brief";
import { projectPageRoute, projectPages } from "./project-pages";

// A static site's page inventory is distinct from its shared scripts and styles.
const counts = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];
export type SitePlan = { minimum: number; paths: string[] };

function pagePath(value: string): string | null {
  const explicitRoute = /^\s*["'`]?\//.test(value);
  const name = value
    .trim()
    .replace(/^["'`]|["'`]$/g, "")
    .replace(/^\.\//, "")
    .replace(/^\//, "")
    .replace(/\/$/, "");
  if (!name || /^(index)$/i.test(name) || (!explicitRoute && /^(home|homepage)$/i.test(name)))
    return "index.html";
  if (
    name.length > 150 ||
    !name.split("/").every((part) => /^[\p{L}\p{N}_-][\p{L}\p{N}_ -]*(?:\.html?)?$/iu.test(part))
  )
    return null;
  const file = /\.html?$/i.test(name) ? name : name.toLowerCase().replace(/ +/g, "-") + ".html";
  if (/^(index|404)\.html?$/i.test(file) || file.includes("/")) return file;
  return "pages/" + file;
}

export function sitePlan(brief: string): SitePlan {
  const prompt = requestedContent(brief);
  const none = { minimum: 0, paths: [] };
  if (
    /\b(?:single|one|1)[ -]page\b|\b(?:delete|remove|rename)\b|\b(?:react|next\.js|vue|svelte|angular|spa)\b/i.test(
      prompt,
    )
  )
    return none;
  const count = prompt
    .match(
      /\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[ -]pages?\b/i,
    )?.[1]
    ?.toLowerCase();
  const multi = /\b(?:multi[ -]?page|multiple pages|separate pages|distinct pages)\b/i.test(prompt);
  const minimum = count ? Number(count) || counts.indexOf(count) : multi ? 2 : 0;
  const paths = new Set<string>();
  // A leading slash is an explicit URL route, not a prose page name.
  // Keep /home distinct from / and never absorb a remote URL or filename
  // with an extension as a requested HTML route.
  if (/\b(?:pages?|routes?|site|website|navigation|build|create|add)\b/i.test(prompt)) {
    for (const match of prompt.matchAll(
      /(?:^|[\s"'`(,:])((?:\/[\w-]+)+(?:\/)?|\/)(?=$|[\s"'`),:;!?]|\.(?![\w]))/gi,
    )) {
      const route = match[1].replace(/\/$/, "");
      if (!route) paths.add("index.html");
      else if (!/^\/(?:api|assets|css|js|node_modules)(?:\/|$)/i.test(route))
        paths.add("pages" + route + ".html");
    }
  }
  for (const match of prompt.matchAll(
    /(?:^|[\s"'`(,])((?:\.?\/)?(?:[\w-]+\/)*[\w-]+\.html?)\b/gi,
  )) {
    const path = pagePath(match[1]);
    if (path) paths.add(path);
  }
  const list =
    prompt.match(/\bpages\s*(?::|including\b|for\b)\s*([^.!?;\n]+)/i)?.[1] ??
    prompt.match(/\bwith\s+([^.!?;\n]+?)\s+pages\b/i)?.[1] ??
    (minimum ? prompt.match(/\b(?:with|including)\s+([^.!?;\n]+)/i)?.[1] : undefined);
  if (list && /,|\band\b|&/i.test(list) && !/\.html?\b/i.test(prompt)) {
    for (const label of list
      .replace(/\s+(?:using|with|featuring|that)\s+.*/i, "")
      .split(/\s*(?:,|\band\b|&)\s*/i)) {
      if (!label || label.split(/\s+/).length > 4) continue;
      const path = pagePath(label);
      if (path) paths.add(path);
    }
  }
  if (!minimum && paths.size === 0) return none;
  return { minimum: Math.max(minimum, paths.size), paths: [...paths].slice(0, 12) };
}

export function plannedSiteFiles(prompt: string, analysisPages: string[], files: string[]) {
  const plan = sitePlan(prompt);
  const result = new Set(files.map((name) => name.replace(/^\.?\//, "")));
  const required = new Set(plan.paths);
  if (!/\b(?:single|one|1)[ -]page\b/i.test(prompt)) {
    for (const name of analysisPages.slice(0, 12)) {
      const path = pagePath(name);
      if (path && !files.some((f) => f.replace(/^\//, "") === path || pagePath(f) === path))
        required.add(path);
    }
  }
  for (const path of required) result.add(path);
  return [...result];
}

export function missingPages(
  plan: SitePlan,
  files: ReadonlyArray<{ path: string; content?: string }>,
): string | null {
  if (!plan.minimum) return null;
  const saved = new Set(
    files
      .filter(
        (f) =>
          /\.html?$/i.test(f.path) &&
          !/(^|\/)404\.html?$/i.test(f.path) &&
          (f.content === undefined || f.content.trim()),
      )
      .map((f) => f.path.replace(/^\//, "")),
  );
  const savedRoutes = new Set(projectPages(files).map((page) => page.route));
  const missing = plan.paths.filter((path) => {
    const route = projectPageRoute(path);
    return !saved.has(path) && (route === null || !savedRoutes.has(route));
  });
  if (missing.length) return "Missing requested pages: " + missing.join(", ");
  if (savedRoutes.size < plan.minimum)
    return "Saved " + savedRoutes.size + " of at least " + plan.minimum + " requested HTML pages.";
  return null;
}
