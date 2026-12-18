export const TOOLCHAINS = [
  "python",
  "html",
  "javascript",
  "typescript",
  "lua",
  "ruby",
  "go",
  "rust",
  "java",
  "cpp",
] as const;
const install = "npm install --no-save --no-audit --no-fund --ignore-scripts --prefix .bw-tools";
export const setupCommands: Record<(typeof TOOLCHAINS)[number], string> = {
  python: "python3 --version && python3 -m pip --version",
  html:
    install + "/html html-validate@10 && .bw-tools/html/node_modules/.bin/html-validate --version",
  javascript: "node --version && npm --version",
  typescript:
    install + "/typescript typescript@5 && .bw-tools/typescript/node_modules/.bin/tsc --version",
  lua: install + "/lua fengari-node-cli@0.1 && .bw-tools/lua/node_modules/.bin/fengari -v",
  ruby: "ruby --version",
  go: "go version",
  rust: "rustc --version",
  java: "javac -version",
  cpp: "g++ --version",
};
export const languageGuide =
  "Use multiple source files for separate concerns. Check available tools before running code. Python: python3 -m unittest discover. TypeScript: compile with tsc, check types, and serve the emitted JavaScript. HTML: link local CSS/JS and test interactions in a browser. Use only the isolated machine for dependencies (npm or python3 -m pip). Keep private scripts, keys and dependencies out of published files. A static site cannot execute Python or raw TS. Inspect exit codes and report missing runtimes honestly.";
export function validSandboxFiles(files: { path: string; content: string }[]) {
  const names = new Set<string>();
  let total = 0;
  return (
    files.length <= 80 &&
    files.every(({ path, content }) => {
      const relative = path.replace(/^\//, "");
      if (
        typeof content !== "string" ||
        !relative ||
        relative.length > 240 ||
        relative
          .split("/")
          .some(
            (piece) => !piece || piece === "." || piece === ".." || /[\\\x00-\x1f]/.test(piece),
          ) ||
        names.has(relative)
      )
        return false;
      names.add(relative);
      total += new TextEncoder().encode(content).length;
      return total <= 2_000_000;
    })
  );
}
