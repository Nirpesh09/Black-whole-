// Hash exactly the stored paths and contents. Sorting makes database row order irrelevant.
export async function studioRevision(files: readonly { path: string; content: string }[]) {
  const ordered = files
    .map(({ path, content }) => [path, content])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const data = new TextEncoder().encode(JSON.stringify(ordered));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
