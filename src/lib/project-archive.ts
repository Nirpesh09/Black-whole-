import { strToU8, zipSync } from "fflate";
import { projectPath } from "./project-path";
export function projectArchive(files: ReadonlyArray<{ path: string; content: string }>) {
  const entries: Record<string, Uint8Array> = Object.create(null);
  for (const file of files) {
    const name = projectPath(file.path.replace(/^\/(?!\/)/, ""));
    if (Object.hasOwn(entries, name)) throw new Error("Duplicate path");
    entries[name] = strToU8(file.content);
  }
  return new Blob([new Uint8Array(zipSync(entries, { level: 1 }))], { type: "application/zip" });
}
