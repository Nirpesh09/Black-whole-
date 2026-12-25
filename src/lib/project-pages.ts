/** Canonical routes and a file inventory derived from durable project files, not a claimed plan. */
export function projectPageRoute(filePath: string): string | null {
  const clean = filePath.replace(/^\.?\/+/, "");
  if (!/\.html?$/i.test(clean) || /(^|\/)404\.html?$/i.test(clean)) return null;
  const parts = clean.split("/");
  if (parts[0] === "pages") parts.shift();
  if (parts.some((part) => !part || part === "." || part === ".." || /[?#\\]/.test(part)))
    return null;
  const last = parts.pop()!.replace(/\.html?$/i, "");
  if (last.toLowerCase() !== "index") parts.push(last);
  return "/" + parts.join("/");
}

export type ProjectPage = { route: string; file: string; title: string };
type Source = { path: string; content?: string };

export function projectPages(files: readonly Source[]): ProjectPage[] {
  const byRoute = new Map<string, { item: ProjectPage; rank: number }>();
  for (const f of files) {
    const route = projectPageRoute(f.path);
    if (route === null || f.content?.trim() === "") continue;
    const file = f.path.replace(/^\.?\/+/, "");
    // Match the existing server's resolution preference: root files first,
    // then root directory index, then generated pages/ paths.
    const rank = (file.startsWith("pages/") ? 2 : 0) + (/\/index\.html?$/i.test(file) ? 1 : 0);
    const previous = byRoute.get(route);
    if (previous && previous.rank <= rank) continue;
    const title =
      /<title[^>]*>([^<]*)<\/title>/i.exec(f.content ?? "")?.[1]?.trim() ||
      (route === "/" ? "Home" : route.slice(1));
    byRoute.set(route, { item: { route, file, title }, rank });
  }
  return [...byRoute.values()]
    .map((value) => value.item)
    .sort((a, b) => (a.route === "/" ? -1 : b.route === "/" ? 1 : a.route.localeCompare(b.route)));
}

/** Only a route from the inventory is passed here. Keep the signed preview params intact. */
export function previewRouteUrl(src: string, route: string): string {
  const [withoutHash, hash] = src.split("#", 2);
  const at = withoutHash.indexOf("?");
  const base = at === -1 ? withoutHash : withoutHash.slice(0, at);
  const query = new URLSearchParams(at === -1 ? "" : withoutHash.slice(at + 1));
  if (route === "/") query.delete("page");
  else query.set("page", route.replace(/^\/+/, ""));
  return base + (query.size ? "?" + query.toString() : "") + (hash ? "#" + hash : "");
}

/** Detect a framework repo before the static HTML planner can alter its layout. */
export function usesFrameworkProject(files: readonly Source[]): boolean {
  const config = files.find((file) => /(^|\/)package\.json$/.test(file.path));
  if (!config?.content) return false;
  try {
    const pkg = JSON.parse(config.content) as {
      dependencies?: Record<string, unknown>;
      devDependencies?: Record<string, unknown>;
    };
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    return [
      "react",
      "next",
      "vue",
      "nuxt",
      "svelte",
      "@sveltejs/kit",
      "@angular/core",
      "astro",
      "@tanstack/react-router",
      "@tanstack/react-start",
      "react-router",
      "@remix-run/react",
      "solid-js",
    ].some((name) => Object.hasOwn(deps, name));
  } catch {
    return false;
  }
}
