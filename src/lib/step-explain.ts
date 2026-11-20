/**
 * Turns a raw agent step label ("Editing src/App.tsx", "Run: npm test") into a
 * one-sentence plain-language explanation shown under the step, so people can
 * follow what the agent is doing and why without reading tool names.
 */
const RULES: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^(understood|understanding|classif)/i, () => "Working out what you asked for and the best way to do it."],
  [/^(plan|planning|outlin)/i, () => "Breaking the request into small, ordered tasks before changing anything."],
  [/^(armed|skills?)/i, () => "Loading the know-how that fits this kind of job."],
  [/^(read|reading|open|opening|view|inspect)\w*\s+(.+)/i, (m) => `Looking at ${m[2]} to understand how it works today.`],
  [/^(search|searching|find|finding|grep|look)\w*\s*(.*)/i, (m) => `Searching the project${m[2] ? ` for ${m[2]}` : ""} to find the right place to change.`],
  [/^(writ|creat|add)\w*\s+(.+)/i, (m) => `Creating ${m[2]} with the new content.`],
  [/^(edit|updat|modif|patch|chang|fix)\w*\s+(.+)/i, (m) => `Changing ${m[2]} — only the lines that need it.`],
  [/^(delet|remov)\w*\s+(.+)/i, (m) => `Removing ${m[2]} because it is no longer needed.`],
  [/^(run|running|exec|command)\w*:?\s*(.+)/i, (m) => `Running \`${m[2]}\` to check the result for real.`],
  [/^(build|building|typecheck|compil)/i, () => "Building the project to catch errors before you see them."],
  [/^(test|testing|verif|check)/i, () => "Checking that the change actually works."],
  [/^(repair|retry|debug)/i, () => "Something failed, so it is fixing the cause and trying again."],
  [/^(publish|deploy)/i, () => "Putting the latest version online."],
  [/^(preview|screenshot|browser)/i, () => "Opening the preview to see the result like a visitor would."],
  [/^(continu)/i, () => "The job is not finished yet, so it keeps going."],
  [/^(paus|connection)/i, () => "The connection dropped; the run will pick up where it stopped."],
  [/^(finish|done|complete|run complete)/i, () => "All steps are done — the summary is below."],
];

export function explainStep(label: string | null | undefined): string | null {
  const clean = String(label ?? "")
    .replace(/^[→✓⚠↻⏸✕▶•\s]+/u, "")
    .trim();
  if (!clean) return null;
  for (const [re, make] of RULES) {
    const m = clean.match(re);
    if (m) return make(m);
  }
  return null;
}
