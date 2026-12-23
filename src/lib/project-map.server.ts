import { projectPath } from "./project-path";
// Project understanding, search, patching and diffs for the build agent.
// Pure functions over the project's real stored files — no model calls.
import { createTwoFilesPatch, diffLines } from "diff";

export type CodeFile = { path: string; content: string };

export type FileMapEntry = {
  path: string;
  bytes: number;
  lines: number;
  kind: string;
  purpose: string;
  imports: string[];
  exports: string[];
  usedBy: string[];
};

const IMPORT_RE =
  /(?:import\s+(?:[^'"]*?\s+from\s+)?|require\(\s*|<script[^>]+src=|<link[^>]+href=|url\()\s*['"]?([^'")\s>]+)['"]?/g;
const EXPORT_RE =
  /export\s+(?:default\s+)?(?:async\s+)?(?:function|const|let|class|type|interface)\s+([A-Za-z0-9_$]+)/g;

function kindOf(path: string) {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (["html", "htm"].includes(ext)) return "page";
  if (["css", "scss"].includes(ext)) return "styles";
  if (["ts", "tsx", "js", "jsx", "mjs"].includes(ext)) return "script";
  if (ext === "json") return "data";
  if (["md", "txt"].includes(ext)) return "doc";
  return ext || "file";
}

function purposeOf(file: CodeFile): string {
  const title = file.content.match(/<title>([^<]{1,80})<\/title>/i)?.[1];
  if (title) return `Page: ${title.trim()}`;
  const h1 = file.content.match(/<h1[^>]*>([^<]{1,80})</i)?.[1];
  if (h1) return `Page headed "${h1.trim()}"`;
  const comment = file.content.match(/^\s*(?:\/\/|\/\*+|<!--)\s*([^\n*]{6,100})/)?.[1];
  if (comment) return comment.trim();
  const exp = [...file.content.matchAll(EXPORT_RE)].slice(0, 3).map((m) => m[1]);
  if (exp.length) return `Exports ${exp.join(", ")}`;
  return kindOf(file.path);
}

function resolveRef(from: string, ref: string, paths: Set<string>): string | null {
  if (/^(https?:|data:|#|mailto:|\/\/)/.test(ref)) return null;
  const base = from.includes("/") ? from.slice(0, from.lastIndexOf("/") + 1) : "";
  const joined = (ref.startsWith("/") ? ref.slice(1) : base + ref).split("/");
  const out: string[] = [];
  for (const seg of joined) {
    if (seg === "..") out.pop();
    else if (seg && seg !== ".") out.push(seg);
  }
  const p = out.join("/");
  for (const c of [
    p,
    `${p}.ts`,
    `${p}.tsx`,
    `${p}.js`,
    `${p}.jsx`,
    `${p}/index.ts`,
    `${p}/index.js`,
  ]) {
    if (paths.has(c)) return c;
  }
  return null;
}

export function buildProjectMap(files: CodeFile[]) {
  const paths = new Set(files.map((f) => f.path));
  const entries: FileMapEntry[] = files.map((f) => {
    const imports = new Set<string>();
    for (const m of f.content.matchAll(IMPORT_RE)) {
      const r = resolveRef(f.path, m[1]!, paths);
      if (r && r !== f.path) imports.add(r);
    }
    return {
      path: f.path,
      bytes: f.content.length,
      lines: f.content.split("\n").length,
      kind: kindOf(f.path),
      purpose: purposeOf(f),
      imports: [...imports],
      exports: [...new Set([...f.content.matchAll(EXPORT_RE)].map((m) => m[1]!))].slice(0, 20),
      usedBy: [],
    };
  });
  const byPath = new Map(entries.map((e) => [e.path, e]));
  for (const e of entries) for (const i of e.imports) byPath.get(i)?.usedBy.push(e.path);
  const entryPoints = entries.filter((e) => e.usedBy.length === 0).map((e) => e.path);
  return {
    files: entries,
    entryPoints,
    totalBytes: entries.reduce((n, e) => n + e.bytes, 0),
    summary: `${entries.length} file(s); entry points: ${entryPoints.join(", ") || "none"}.`,
  };
}

type SearchAtom = { test: (char: string) => boolean; quantifier: "one" | "star" | "optional" };

/** A small, non-backtracking regular-expression subset for code search.
 *  Supports literals, classes, dot, anchors, common escapes and * + ?.
 *  Groups, alternation, lookaround, backreferences and counted repetitions
 *  are deliberately unsupported; callers can split those searches.
 */
function compileLinearPattern(query: string) {
  if (!query || query.length > 200) throw new Error("Pattern too complex");
  let from = 0,
    to = query.length;
  const anchoredStart = query[0] === "^";
  if (anchoredStart) from++;
  const anchoredEnd =
    query.endsWith("$") &&
    (() => {
      let slashes = 0;
      for (let i = query.length - 2; i >= 0 && query[i] === "\\"; i--) slashes++;
      return slashes % 2 === 0;
    })();
  if (anchoredEnd) to--;
  const atoms: SearchAtom[] = [];
  while (from < to) {
    const start = from;
    const ch = query[from++]!;
    if (ch === "[") {
      if (query[from] === "^") from++;
      const contentStart = from;
      let closed = false;
      while (from < to) {
        const next = query[from++]!;
        if (next === "\\") {
          const escaped = query[from++];
          if (!escaped || !/[dDsSwW\\\]\[\-^]/.test(escaped))
            throw new Error("Unsupported class escape");
        } else if (next === "]") {
          closed = true;
          break;
        } else if (next === "[") throw new Error("Nested class");
      }
      if (!closed || from - 1 === contentStart) throw new Error("Invalid class");
    } else if (ch === "\\") {
      const escaped = query[from++];
      if (!escaped || !/[dDsSwW\\.^$*+?()[\]{}|]/.test(escaped))
        throw new Error("Unsupported escape");
    } else if (/[*+?(){}|^$\]]/.test(ch)) {
      throw new Error("Unsupported pattern operator");
    }
    // This RegExp contains exactly one atom, never a caller-supplied expression
    // with a repetition/group/backreference. The NFA below handles repetition.
    const re = new RegExp("^(?:" + query.slice(start, from) + ")$", "i");
    const test = (char: string) => re.test(char);
    const next = query[from];
    if (from < to && next === "+") {
      atoms.push({ test, quantifier: "one" }, { test, quantifier: "star" });
      from++;
    } else if (from < to && next === "*") {
      atoms.push({ test, quantifier: "star" });
      from++;
    } else if (from < to && next === "?") {
      atoms.push({ test, quantifier: "optional" });
      from++;
    } else atoms.push({ test, quantifier: "one" });
  }
  const close = (states: Uint8Array) => {
    for (let i = 0; i < atoms.length; i++)
      if (states[i] && atoms[i]!.quantifier !== "one") states[i + 1] = 1;
  };
  return {
    width: atoms.length + 1,
    test(line: string): boolean {
      let active = new Uint8Array(atoms.length + 1);
      active[0] = 1;
      close(active);
      for (let i = 0; i < line.length; i++) {
        if (!anchoredEnd && active[atoms.length]) return true;
        const next = new Uint8Array(atoms.length + 1);
        if (!anchoredStart) next[0] = 1;
        for (let state = 0; state < atoms.length; state++)
          if (active[state] && atoms[state]!.test(line[i]!)) {
            next[atoms[state]!.quantifier === "star" ? state : state + 1] = 1;
          }
        close(next);
        active = next;
      }
      return !!active[atoms.length];
    },
  };
}

export function searchCode(files: CodeFile[], query: string, isRegex = false, max = 60) {
  let pattern: ReturnType<typeof compileLinearPattern> | null = null;
  const literal = query.toLowerCase();
  if (!query || query.length > 1000)
    return { matches: [], error: "Search query is empty or too long" };
  try {
    if (isRegex) pattern = compileLinearPattern(query);
  } catch {
    return {
      matches: [],
      error:
        "Unsupported pattern: use literals, classes, anchors and simple repetition (no groups, alternation or backreferences)",
    };
  }
  const matches: { path: string; line: number; text: string }[] = [];
  const limit = Number.isFinite(max) ? Math.min(100, Math.max(1, Math.floor(max))) : 60;
  let budget = 4_000_000;
  for (const f of files) {
    const lines = f.content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      if (matches.length >= limit) return { matches, truncated: true };
      const line = lines[i]!.slice(0, 2000);
      budget -= (line.length + 1) * (pattern?.width ?? 1);
      if (budget < 0) return { matches, truncated: true };
      if (pattern ? pattern.test(line) : line.toLowerCase().includes(literal))
        matches.push({ path: f.path, line: i + 1, text: line.trim().slice(0, 200) });
    }
  }
  return { matches, truncated: false };
}

export function findReferences(files: CodeFile[], symbol: string) {
  // The symbol is caller text: always escaped, and only the start of a very
  // long line is scanned, so no pattern can stall the search.
  const escaped = symbol.slice(0, 120).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const word = new RegExp(`\\b${escaped}\\b`);
  const definitionRe = new RegExp(
    `(function|const|let|var|class|id=["']|\\.|#)\\s*${escaped}\\b|export\\s[^\\n]{0,200}\\b${escaped}\\b`,
  );
  const refs: { path: string; line: number; text: string; definition: boolean }[] = [];
  for (const f of files) {
    f.content.split("\n").forEach((line, i) => {
      const text = line.slice(0, 2000);
      if (!word.test(text)) return;
      const definition = definitionRe.test(text);
      refs.push({ path: f.path, line: i + 1, text: text.trim().slice(0, 200), definition });
    });
  }
  return { symbol, references: refs.slice(0, 80), files: [...new Set(refs.map((r) => r.path))] };
}

export type PatchEdit = {
  path: string;
  find?: string | null;
  replace?: string | null;
  content?: string | null;
  delete?: boolean | null;
};

/** Apply exact find/replace edits. Returns an error when any anchor doesn't match exactly once. */
export function applyEdits(files: CodeFile[], edits: PatchEdit[]) {
  const next = new Map(files.map((f) => [f.path, f.content]));
  const errors: string[] = [];
  for (const e of edits) {
    let path: string;
    try {
      path = projectPath(e.path.replace(/^\/(?!\/)/, ""));
    } catch {
      errors.push("Invalid project file path: " + e.path.slice(0, 120));
      continue;
    }
    if (e.delete) {
      if (!next.delete(path)) errors.push(`${path}: cannot delete, file not found`);
      continue;
    }
    if (typeof e.content === "string" && e.find == null) {
      next.set(path, e.content);
      continue;
    }
    const current = next.get(path);
    if (current == null) {
      errors.push(`${path}: file not found`);
      continue;
    }
    if (!e.find) {
      errors.push(`${path}: an edit needs "find" text or full "content"`);
      continue;
    }
    const count = current.split(e.find).length - 1;
    if (count !== 1) {
      errors.push(
        `${path}: find text matched ${count} times (must match exactly once) — read_file and copy the exact text`,
      );
      continue;
    }
    next.set(
      path,
      current.replace(e.find, () => e.replace ?? ""),
    );
  }
  return { files: [...next].map(([path, content]) => ({ path, content })), errors };
}

export type FileDiff = {
  path: string;
  status: "added" | "modified" | "removed";
  added: number;
  removed: number;
  patch: string;
};

export function diffFileSets(before: CodeFile[], after: CodeFile[]): FileDiff[] {
  const a = new Map(before.map((f) => [f.path, f.content]));
  const b = new Map(after.map((f) => [f.path, f.content]));
  const out: FileDiff[] = [];
  for (const path of new Set([...a.keys(), ...b.keys()])) {
    const oldC = a.get(path) ?? "";
    const newC = b.get(path) ?? "";
    if (a.has(path) && b.has(path) && oldC === newC) continue;
    let added = 0;
    let removed = 0;
    for (const part of diffLines(oldC, newC)) {
      if (part.added) added += part.count ?? 0;
      if (part.removed) removed += part.count ?? 0;
    }
    const patch = createTwoFilesPatch(path, path, oldC, newC, "", "", { context: 2 });
    out.push({
      path,
      status: !a.has(path) ? "added" : !b.has(path) ? "removed" : "modified",
      added,
      removed,
      // Keep the streamed diff light; very large rewrites are summarised.
      patch: patch.length > 12000 ? `${patch.slice(0, 12000)}\n… (diff truncated)` : patch,
    });
  }
  return out.sort((x, y) => x.path.localeCompare(y.path));
}
