// ---------------------------------------------------------------------------
// How a finished agent message is read back to the user.
//
// The model writes a short opening line before it starts working and its
// real answer after the last tool call. Both are shown, in order; nothing
// in between is invented. The headline is decided from what the run
// actually recorded (files written, final check verdict), never from the
// model's own claims.
// Pure and browser-safe so it can be checked without a renderer.
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPart = any;

const WRITE_TOOLS = new Set(["build_website", "apply_patch", "write_file", "rename_file", "restore_checkpoint"]);

function isToolPart(p: AnyPart): boolean {
  return typeof p?.type === "string" && (p.type.startsWith("tool-") || p.type === "dynamic-tool");
}

function cleanAnswer(text: string): string {
  return text
    .split("\n")
    .filter((line) => !/^\s*NEXT STEPS?:/i.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The opening line (if the run worked between it and the answer) and the answer. */
export function splitAnswer(parts: AnyPart[]): { intro: string; answer: string } {
  const list = Array.isArray(parts) ? parts : [];
  const texts: { i: number; text: string }[] = [];
  let lastTool = -1;
  list.forEach((p, i) => {
    if (p?.type === "text" && typeof p.text === "string" && p.text.trim()) texts.push({ i, text: p.text.trim() });
    if (isToolPart(p)) lastTool = i;
  });
  if (!texts.length) return { intro: "", answer: "" };

  let finals = texts.filter((t) => t.i > lastTool);
  if (!finals.length) finals = [texts[texts.length - 1]];
  const first = texts[0];
  const intro = first.i < lastTool && !finals.includes(first) ? cleanAnswer(first.text) : "";
  return { intro, answer: cleanAnswer(finals.map((t) => t.text).join("\n\n")) };
}

export type RunHeadline = { tone: "done" | "warn"; text: string } | null;

/** One honest line on top of the answer, or nothing when no code changed and no check failed. */
export function runHeadline(parts: AnyPart[]): RunHeadline {
  const list = Array.isArray(parts) ? parts : [];
  let wrote = 0;
  let built = false;
  let checksOk: boolean | null = null;
  let title: string | null = null;
  let summaryFiles = -1;
  for (const p of list) {
    if (p?.type === "data-summary" && p.data) {
      if (Array.isArray(p.data.filesChanged)) summaryFiles = p.data.filesChanged.length;
      if (typeof p.data.checksOk === "boolean") checksOk = p.data.checksOk;
    }
    if (!isToolPart(p) || p.state !== "output-available") continue;
    const name = String(p.type).replace(/^tool-/, "");
    if ((name === "review_brief" || name === "analyze_request") && p.output) {
      const t = p.output?.analysis?.title ?? p.output?.title;
      if (typeof t === "string" && t.trim()) title = t.trim().slice(0, 80);
    }
    if (!WRITE_TOOLS.has(name) || p.output?.error) continue;
    wrote++;
    if (name === "build_website") built = true;
    const ok = p.output?.checks?.ok;
    if (typeof ok === "boolean") checksOk = ok;
  }
  const changed = summaryFiles >= 0 ? summaryFiles : wrote;
  if (checksOk === false) return { tone: "warn", text: "Finished with open issues" };
  if (changed === 0 && wrote === 0) return null;
  if (built) return { tone: "done", text: `Built ${title ?? "your site"}` };
  const n = changed || wrote;
  return { tone: "done", text: `${n} file${n === 1 ? "" : "s"} changed` };
}

/** The run's real duration, from its recorded summary. */
export function runDurationMs(parts: AnyPart[]): number | null {
  const list = Array.isArray(parts) ? parts : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    if (p?.type === "data-summary" && typeof p.data?.durationMs === "number" && p.data.durationMs > 0) {
      return p.data.durationMs;
    }
  }
  return null;
}
