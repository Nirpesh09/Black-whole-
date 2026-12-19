/** Reject ambiguous paths before applying a patch, persisting it or exporting it. */
export function projectPath(input: string): string {
  const path = input.trim().replaceAll("\\", "/").replace(/^\.\//, "");
  if (
    !path ||
    /\p{Cc}|^[a-z]:|%(?:2f|5c|2e|00)/iu.test(path) ||
    path
      .split("/")
      .some(
        (segment) =>
          !segment || segment === "." || segment === ".." || segment.toLowerCase() === ".git",
      )
  ) {
    throw new Error("Invalid project file path: " + input.slice(0, 120));
  }
  return path;
}
