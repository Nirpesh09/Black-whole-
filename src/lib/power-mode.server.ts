// Server-only. Power Mode second pass: Gemini drafts, Mistral Codestral refines.
export type PowerFile = { path: string; content: string };

export type RefineResult = {
  ran: boolean;
  files: PowerFile[];
  notes: string[];
  /** Set when Power Mode was requested but could not run. */
  skippedReason?: string;
};

const REFINE_SYSTEM = `You are Codestral, a senior front-end engineer doing a final correctness and quality pass on a website another model drafted.

Rules:
- Fix real defects only: broken or missing relative links between files, invalid HTML/CSS/JS, unclosed tags, duplicated IDs, dead buttons, unused or undefined CSS variables, JS that references elements that do not exist, missing alt text, missing meta/OG tags, mobile overflow, and low-contrast text.
- Keep the existing design direction, palette, copy and structure. Do not redesign.
- Keep the same file set and file names. Do not move a file to a different folder: all CSS stays in css/styles.css, all JS in js/app.js, and shared data stays in js/data.js.
- Return STRICT JSON only, no markdown fences, in this exact shape:
  {"notes":["short note", ...],"files":[{"path":"index.html","content":"..."}]}
- Include in "files" ONLY the files you actually changed. Return an empty files array when the draft is already correct.`;

/**
 * Runs the refinement pass against Mistral's API directly. Never throws: a failed
 * refinement leaves the drafted files untouched so the build still ships.
 */
export async function refineWithMistral(
  files: PowerFile[],
  context: { prompt: string },
): Promise<RefineResult> {
  const apiKey = process.env["MISTRAL_API_KEY"];
  if (!apiKey) {
    return { ran: false, files, notes: [], skippedReason: "Power Mode needs a Mistral API key." };
  }

  const payload = files
    .map((f) => `--- ${f.path} ---\n${f.content.slice(0, 14000)}`)
    .join("\n\n");

  try {
    const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "codestral-latest",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: REFINE_SYSTEM },
          {
            role: "user",
            content: `Original request: """${context.prompt}"""\n\nDrafted project:\n\n${payload}`,
          },
        ],
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("[powerMode] Mistral refinement failed:", res.status, detail.slice(0, 400));
      return {
        ran: false,
        files,
        notes: [],
        skippedReason:
          res.status === 401
            ? "Mistral rejected the API key, so the refinement pass was skipped."
            : `Mistral returned ${res.status}, so the refinement pass was skipped.`,
      };
    }

    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const raw = json.choices?.[0]?.message?.content?.trim() ?? "";
    const cleaned = raw.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    const parsed = JSON.parse(cleaned) as { notes?: string[]; files?: PowerFile[] };

    const merged = [...files];
    for (const fixed of parsed.files ?? []) {
      if (!fixed?.path || !fixed?.content) continue;
      const i = merged.findIndex((f) => f.path === fixed.path);
      if (i >= 0) merged[i] = { path: fixed.path, content: fixed.content };
      else merged.push({ path: fixed.path, content: fixed.content });
    }

    return {
      ran: true,
      files: merged,
      notes: (parsed.notes ?? []).slice(0, 8),
    };
  } catch (err) {
    console.error("[powerMode] refinement error:", err);
    return { ran: false, files, notes: [], skippedReason: "The refinement pass could not complete." };
  }
}
