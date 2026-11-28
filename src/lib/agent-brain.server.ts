// Shared "agent brain" used by BOTH agents (Superagent and the project builder).
// It owns the four stages that make a build feel deliberate instead of random:
//   1. analyse the brief   2. propose a plan   3. build premium output   4. self-review
//
// Everything here is server-only. It never fabricates a result: each stage runs a
// real model call and returns exactly what came back.
import { Output, streamText } from "ai";
import { z } from "zod";
import {
  getModelProvider,
  getModelProviderOptions,
  cloudflareProvider,
  pollinationsProvider,
  inceptionLabsProvider,
  openTyphoonProvider,
  sarvamProvider,
  aionProvider,
  tokenReplyProvider,
} from "./ai-gateway.server";
import { isFableModelId } from "./fable-models";
import { geminiModel } from "./agent-ai.server";
import { assembleHtml, type GeneratedFile } from "./cosmic-agent.server";
import { throwDescribedAiError } from "./ai-errors";
import { detectGameDimension, THREE_VENDOR_PATH, type GameDimension } from "./game-mode";

/** Design + quality contract every generated site must satisfy. */
export const PREMIUM_BUILD_RULES = `
QUALITY CONTRACT — the output must look like a designer built it, not a template:

DESIGN SYSTEM FIRST
- styles.css must open with a :root block of design tokens: colour palette (background, surface, foreground, muted, primary, primary-foreground, accent, border), a type scale, spacing scale, radii, shadows and motion timings. Every rule below uses those tokens — no ad-hoc hex values scattered through the file.
- Choose a palette that fits THIS business. Never default to purple/indigo on white, and never reuse the same palette for a different brief.
- Pair two real Google Fonts (a display face and a text face) loaded with a <link> tag.

STRUCTURE
- Multi-page when the brief implies it: index.html plus the other pages, sharing an identical header and footer with working relative links between them.
- Each page has a distinctive hero (not a centered headline on a gradient), then real, varied sections — alternating layouts, a feature grid, proof/testimonial, FAQ or pricing where relevant, and a strong closing CTA.

CONTENT
- Write real copy for this specific business: names, offers, prices, hours, locations, testimonials with names. Never lorem ipsum, never "Your text here", never TODO.

CRAFT
- Fully responsive (mobile-first, no horizontal overflow), keyboard accessible, WCAG-AA contrast, semantic landmarks, alt text on every image.
- Tasteful motion: hover transitions and scroll reveals via IntersectionObserver in script.js. Nothing that jitters or blocks reading.
- Complete <head>: title, meta description, OG + Twitter tags, viewport, an inline SVG favicon as a data URI.
- SEO & METADATA (every page, every edit — not only when the user says "seo"): every page gets a unique, honest title and description; one H1 per page with a heading order that describes the structure; Open Graph and Twitter card tags with a REAL image (never a placeholder) so links preview correctly; the content itself lives in the served HTML, not only injected by script.
- PROTECTED ASSETS (slice 3): the site's title, meta description, og:image, banner/hero <img> and any user-uploaded image URL are carried over VERBATIM on every edit unless the user explicitly asked to change them. Never regenerate a banner, swap a user photo for a stock photo, or drop the head to "clean it up". If a previous file set exists, its head and hero image are the source of truth.
- Images from https://images.unsplash.com or https://picsum.photos only. No external JS frameworks or CDNs.
`.trim();

/** Game builder contract: single self-contained HTML file, zero external assets, 60fps loop, juice. */
export const GAME_BUILD_RULES = `
GAME OUTPUT CONTRACT & HIGH-LEVEL STANDARDS — ELITE TIER:
You are building a game that must feel like a polished indie release, not a demo.
Preserve the requested genre and apply the following techniques only where they fit the game.

ARCHITECTURE:
- SINGLE self-contained HTML file ("index.html") with all CSS inside <style> and all JS inside <script>.
- ZERO external network assets: NO CDNs, NO external images, audio files or fonts. For 3D only, the platform's same-origin three.js module is permitted.
- Clean modular JS inside the single file: separate sections for Config, Audio, Input, Entities, Physics, Renderer, UI, Game States.

GAME LOOP & PERFORMANCE:
- Fixed-timestep game loop with requestAnimationFrame and delta accumulation (steady 60fps, no spiral of death — clamp delta).
- Render at an appropriate device-pixel ratio with responsive resizing.
- Object pooling for bullets/particles/pickups — zero per-frame allocation in hot paths.
- No DOM thrashing: HUD updates via cached references, throttled to when values change.
- Fully responsive: canvas scales to viewport, letterboxed or full-bleed with safe areas.

PHYSICS & CONTROLS:
- Precise collision (AABB, circle-circle, SAT) with swept checks to prevent tunneling at high speed.
- Universal controls: Keyboard (WASD, Arrows, Space, Esc/P for pause), Mouse (aim/click), AND on-screen touch controls (virtual joystick or D-pad + action buttons) that appear on touch devices.
- Input buffering and coyote time for platformers; aim assist feel for shooters.

AUDIO (all procedural via Web Audio API):
- AudioContext created/resumed on first user gesture (click/tap/keydown).
- Sound generator: jump, shoot, hit, explosion, coin/pickup, powerup, win fanfare, game-over sting, UI click.
- Simple adaptive music: bass + arpeggio loop that intensifies with level/wave.
- Master mute toggle (M key + on-screen button), persisted in localStorage.

PROGRESSION & DEPTH:
- At least 3 distinct stages/levels OR escalating waves with a tuned difficulty curve (enemy speed, count, patterns scale).
- Unlockables or upgrades between levels (choose 1 of 3 power-ups, or spend collected currency).
- Score system with combos/multipliers; high score persisted in localStorage (try/catch wrapped).

GAME STATES & UI:
- Title/Start screen with game name, "how to play" controls diagram, and best score.
- HUD: score, high score, health/lives, level/wave, pause button, mute button.
- Pause menu (Esc/P or button): resume, restart, quit-to-title, mute toggle.
- Game Over screen: final score, best score, "new best!" celebration, restart button (no page reload).
- Victory screen for finite games: time, score, rank (S/A/B/C), play-again.

GAME FEEL (JUICE) — this is what separates good from great:
- Particle explosions, trails, muzzle flashes, pickup sparkles.
- Screen shake with trauma-based decay (bigger events = bigger shake).
- Hit-stop (brief freeze frames on impactful hits), knockback, damage flash.
- Easing on all UI transitions; button hover/press states.
- Damage numbers or floating score popups.

VISUAL POLISH:
- Cohesive art direction: pick ONE style (neon glow, pixel art, flat vector, painterly gradient) and commit.
- Parallax background layers for depth.
- Vignette + subtle CRT/scanline optional toggle for retro styles.
- Consistent palette (define CSS variables / JS constants up top).
- Run available checks and report their real results. Static analysis does not prove gameplay works; do not claim a browser playtest unless one actually ran.
`.trim();

// ---------------------------------------------------------------- analysis --

const analysisSchema = z.object({
  productType: z.string(),
  audience: z.string(),
  tone: z.string(),
  designDirection: z.string(),
  palette: z.array(z.string()),
  pages: z.array(z.string()),
  sections: z.array(z.string()),
  files: z.array(z.string()),
  steps: z.array(z.string()),
  unknowns: z.array(z.string()),
  needsClarification: z.boolean(),
  clarifyQuestion: z.string(),
  clarifyOptions: z.array(z.string()),
  title: z.string(),
});

export type BriefAnalysis = z.infer<typeof analysisSchema>;

const FALLBACK: BriefAnalysis = {
  productType: "website",
  audience: "general visitors",
  tone: "modern and confident",
  designDirection: "clean editorial layout with a warm neutral palette",
  palette: ["#0F172A", "#F8FAFC", "#C2410C"],
  pages: ["index.html"],
  sections: ["Hero", "Features", "Proof", "Call to action"],
  files: ["index.html", "styles.css", "script.js"],
  steps: [
    "Define the design system and palette",
    "Build the hero and navigation",
    "Build the content sections",
    "Polish responsiveness and motion",
  ],
  unknowns: [],
  needsClarification: false,
  clarifyQuestion: "",
  clarifyOptions: [],
  title: "New site",
};

const GAME_FALLBACK: BriefAnalysis = {
  ...FALLBACK,
  productType: "browser game",
  audience: "players",
  tone: "responsive and engaging",
  designDirection: "Choose a visual style appropriate to the player's request",
  sections: ["start screen", "gameplay", "pause and results"],
  files: ["index.html"],
  steps: ["Implement the game loop and controls", "Build the requested gameplay", "Add game states and feedback", "Check the saved game"],
  title: "New game",
};

/**
 * Stage 1 — read the request like a product designer would and decide what the
 * site actually needs, plus whether one thing is genuinely still unknown.
 */
export async function analyseBrief(opts: {
  prompt: string;
  existingFiles?: string[];
  projectName?: string;
  modelId?: string;
  /** The run's fallback chain (primary excluded): one retry rides the first. */
  fallbackModelIds?: string[];
  isGame?: boolean;
  gameDimension?: GameDimension;
}): Promise<BriefAnalysis> {
  const isGame = !!opts.isGame;
  const runAnalysis = async (modelId?: string): Promise<BriefAnalysis> => {
    const result = streamText({
      model: getModelProvider(modelId),
      abortSignal: AbortSignal.timeout(120_000),
      output: Output.object({ schema: analysisSchema }),
      providerOptions: getModelProviderOptions(modelId) as any,
      system: isGame
        ? `You are the Game Builder Agent analysing a browser game brief before any code is written.
Extract what the game really needs: product type ("browser game"), audience ("players"), tone, a specific art direction for ${opts.gameDimension ?? detectGameDimension(opts.prompt)}, a concrete hex palette, the pages (["index.html"]), the sections (["start_screen", "hud", "game_canvas", "game_over"]), the files (["index.html"]) and 3-7 game development build steps.
Make confident game design assumptions. Set needsClarification false, leave clarifyQuestion and clarifyOptions empty, and never block a Build-mode run for questions. Use English only.
${GAME_BUILD_RULES}`
        : `You are a senior product designer analysing a website brief before any code is written.
Extract what the site really needs: product type, audience, tone, a specific design direction (materials, typography feel, layout idea — not "modern and clean"), a concrete hex palette, the pages, the sections, the files and 3-7 build steps.
Make confident product and design assumptions. Set needsClarification false, leave clarifyQuestion and clarifyOptions empty, and never block a Build-mode run for questions. Use English only.
${PREMIUM_BUILD_RULES}`,
      prompt: `Brief: """${opts.prompt}"""
Project name: ${opts.projectName ?? "(none)"}
Existing files: ${opts.existingFiles?.length ? opts.existingFiles.join(", ") : "(none — this is a new build)"}`,
    });
    return await result.output;
  };
  try {
    return await runAnalysis(opts.modelId);
  } catch (err) {
    // A dead or rate-limited head provider used to degrade every build to
    // the canned FALLBACK analysis below. When the caller supplied the
    // run's fallback chain, retry ONCE on its first provider before
    // giving up — this analysis shapes the whole build.
    const fallback = (opts.fallbackModelIds ?? []).find(
      (id) => !!id && id !== opts.modelId,
    );
    if (fallback) {
      try {
        return await runAnalysis(fallback);
      } catch (fallbackErr) {
        console.error("[analyseBrief] fallback provider also failed:", fallbackErr);
      }
    }
    console.error("[analyseBrief] failed:", err);
    const fallbackAnalysis = isGame ? GAME_FALLBACK : FALLBACK;
    return { ...fallbackAnalysis, title: opts.projectName ?? fallbackAnalysis.title };
  }
}

// ---------------------------------------------------------------- review --

const briefReviewSchema = analysisSchema.extend({
  score: z.number(),
  enhanced: z.string(),
  stack: z.string(),
  questions: z.array(z.object({ question: z.string(), suggestion: z.string() })),
});

export type BriefReview = z.infer<typeof briefReviewSchema>;

/**
 * Stage 0 — one pass that does what score_prompt, enhance_prompt and
 * analyze_request used to do in three separate tool round-trips (plus their
 * own replay round-trips): grade the brief 0-100, write the enriched final
 * brief + stack when it is buildable, and extract the full design analysis.
 * Collapsing them keeps free-tier BYOK keys inside their token-per-minute
 * quota: one big request instead of five.
 */
export async function reviewBrief(opts: {
  prompt: string;
  existingFiles?: string[];
  projectName?: string;
  modelId?: string;
  isGame?: boolean;
  gameDimension?: GameDimension;
}): Promise<BriefReview> {
  const isGame = !!opts.isGame;
  try {
    const result = streamText({
      model: getModelProvider(opts.modelId),
      abortSignal: AbortSignal.timeout(120_000),
      output: Output.object({ schema: briefReviewSchema }),
      providerOptions: getModelProviderOptions(opts.modelId) as any,
      system: isGame
        ? `You are the Game Builder Agent reviewing a browser game brief before any code is written. Do three things in one pass:
1. Grade how complete the brief is (0-100) in "score". A brief detailing game mechanics, controls, and progression scores high.
2. Restate the brief as a clear enriched build brief, plus the stack for a ${opts.gameDimension ?? detectGameDimension(opts.prompt)} browser game in "stack".
3. Extract what the game needs: product type ("browser game"), audience ("players"), tone ("immersive and responsive"), design direction (graphics style, visual juice, screen shake), concrete hex palette, pages (["index.html"]), sections (["start_screen", "hud", "canvas", "game_over"]), files (["index.html"]) and 3-7 ordered game build steps (loop, renderer, physics, controls, audio, stages, polish).
Only list questions in "questions" (max 2, each with a concrete suggested answer) for genuinely blocking unknowns. Most briefs need zero questions. Set needsClarification false, leave clarifyQuestion and clarifyOptions empty, and never block a Build-mode run for questions: the agent always builds. Use English only.
${GAME_BUILD_RULES}`
        : `You are a senior product designer reviewing a website brief before any code is written. Do three things in one pass:
1. Grade how complete the brief is (0-100) in "score". A one-liner like "Makena 3D landing page" scores 30-45%; a brief naming the product, audience, sections and goal scores high.
2. ALWAYS restate the brief as one clear, enriched 2-4 sentence build brief in "enhanced", plus the stack line you will build with in "stack" — even for thin briefs. Make confident product and design assumptions to fill every gap yourself; never leave "enhanced", "stack", or any analysis field empty.
3. Extract what the site really needs: product type, audience, tone, a specific design direction (materials, typography feel, layout idea — not "modern and clean"), a concrete hex palette, the pages, the sections, the files and 3-7 build steps.
Only list questions in "questions" (max 2, each with a concrete suggested answer) for genuinely blocking unknowns — a missing asset or vague aesthetic is NOT blocking, pick a sensible default. Most briefs need zero questions. Set needsClarification false, leave clarifyQuestion and clarifyOptions empty, and never block a Build-mode run for questions: the agent always builds. Use English only.
${PREMIUM_BUILD_RULES}`,
      prompt: `Brief: """${opts.prompt}"""
Project name: ${opts.projectName ?? "(none)"}
Existing files: ${opts.existingFiles?.length ? opts.existingFiles.join(", ") : "(none — this is a new build)"}`,
    });
    const out = await result.output;
    return { ...out, questions: out.questions ?? [] };
  } catch (err) {
    console.error("[reviewBrief] failed:", err);
    const fallback = isGame ? GAME_FALLBACK : FALLBACK;
    return {
      ...fallback,
      score: 75,
      enhanced: opts.prompt,
      stack: isGame
        ? (opts.gameDimension ?? detectGameDimension(opts.prompt)) === "3d"
          ? "Three.js, Vanilla JS, Web Audio API"
          : "HTML5 Canvas 2D, Vanilla JS, Web Audio API"
        : "HTML5, hand-written CSS design tokens, vanilla JavaScript",
      questions: [],
      title: opts.projectName ?? fallback.title,
    };
  }
}

// ------------------------------------------------------------- build + QA --

/**
 * File generation format (hotfix): the draft is requested as delimited
 * plain-text blocks, NOT one JSON object. Free-pool models reliably mangle
 * a whole project serialized as JSON (unescaped code strings, truncation),
 * which made build_website fail and retry forever; raw blocks need no
 * escaping and parse tolerantly.
 */
const FILE_FORMAT_INSTRUCTIONS = `

OUTPUT FORMAT — follow exactly:
- Output ONLY file blocks. No commentary before, between, or after them.
- Start each file with its own line: ===FILE: <relative path>===
- Then the file's complete raw content, exactly as it should be saved — no escaping, no code fences around it.
- End the whole output with a line containing only: ===END===`;

/** Tolerant parser for the ===FILE: path=== block format. */
const OUTPUT_TOKEN_CAP = 12000;

export function parseDelimitedFiles(text: string): { path: string; content: string }[] {
  const out: { path: string; content: string }[] = [];
  const re = /^===FILE:[ \t]*(.+?)[ \t]*===[ \t]*$/gm;
  let m: RegExpExecArray | null;
  let prev: { path: string; start: number } | null = null;
  const push = (end: number) => {
    if (!prev) return;
    let content = text.slice(prev.start, end);
    const endMark = content.search(/\n===END===[ \t]*$/m);
    if (endMark >= 0) content = content.slice(0, endMark);
    if (content.startsWith("\n")) content = content.slice(1);
    const lines = content.split("\n");
    if (lines[0]?.trim().startsWith("```")) lines.shift();
    if (lines.length && lines[lines.length - 1]?.trim() === "```") lines.pop();
    content = lines.join("\n").replace(/\s+$/, "");
    if (content.trim()) out.push({ path: prev.path, content: content + "\n" });
  };
  while ((m = re.exec(text))) {
    if (prev) push(m.index);
    prev = { path: m[1].trim(), start: m.index + m[0].length };
  }
  if (prev) push(text.length);
  return out;
}

const reviewSchema = z.object({
  issues: z.array(z.string()),
  fixedFiles: z.array(z.object({ path: z.string(), content: z.string() })),
});

/**
 * Per-file replies must be the file's raw content; models still sometimes
 * wrap it in a code fence. Strip a wrapping fence and normalise the
 * trailing newline the way parseDelimitedFiles does for block replies.
 */
function stripWrappingCodeFence(text: string): string {
  const lines = text.replace(/\s+$/, "").split("\n");
  if (lines[0]?.trim().startsWith("```")) lines.shift();
  if (lines.length && lines[lines.length - 1]?.trim() === "```") lines.pop();
  const content = lines.join("\n").replace(/\s+$/, "");
  return content ? content + "\n" : "";
}

/**
 * Guarantees a real multi-file project. When the model returns a single HTML
 * document, its inline <style> and <script> blocks are extracted into real
 * styles.css / script.js files and linked from the HTML.
 */
function splitSingleFile(files: GeneratedFile[]): GeneratedFile[] {
  const htmlFiles = files.filter((f) => /\.html?$/i.test(f.path));
  if (files.length > 1 || htmlFiles.length !== 1) return files;

  const html = htmlFiles[0];
  let content = html.content;
  const css: string[] = [];
  const js: string[] = [];

  content = content.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_m, body: string) => {
    css.push(body.trim());
    return "";
  });
  content = content.replace(
    // Extract only executable scripts: skip external (src=) scripts and
    // non-executable blocks (JSON-LD, JSON data, templates), which would
    // otherwise land in script.js and kill all page JS with a SyntaxError.
    /<script(?![^>]*\bsrc=)(?![^>]*\btype\s*=\s*["']?(?:application\/(?:ld\+)?json|text\/(?:template|html)))[^>]*>([\s\S]*?)<\/script>/gi,
    (_m, body: string) => {
      js.push(body.trim());
      return "";
    },
  );

  const out: GeneratedFile[] = [];
  if (css.length) {
    out.push({ path: "styles.css", content: css.join("\n\n") });
    if (!/href=["']styles\.css["']/.test(content)) {
      content = content.replace(
        /<\/head>/i,
        '  <link rel="stylesheet" href="styles.css" />\n</head>',
      );
    }
  }
  if (js.length) {
    out.push({ path: "script.js", content: js.join("\n\n") });
    if (!/src=["']script\.js["']/.test(content)) {
      content = content.replace(/<\/body>/i, '  <script src="script.js"></script>\n</body>');
    }
  }
  if (!out.length) return files;
  return [{ path: html.path, content }, ...out];
}

export type PremiumBuild = {
  files: GeneratedFile[];
  html: string;
  issues: string[];
  /** Notes from the Power Mode refinement pass, when it ran. */
  refineNotes?: string[];
  refineSkipped?: string;
  /**
   * Non-game per-file flow only: files that failed generation on every
   * attempt (or were deferred when the whole-draft budget ran out) and
   * are missing from `files`. The caller still persists + previews the
   * partial set and tells the model which files to write itself. Always
   * empty for game builds and for complete site builds.
   */
  failedFiles: string[];
};

/**
 * Slice 3 — previous-file excerpt. The old 9,000-char cut truncated long
 * index.html files mid-file, so the model never saw the tail — exactly
 * where banner markup and the SEO head live. This always keeps the FULL
 * <head> plus the opening of the body (hero section), and the full file
 * when it fits, bounded so one huge file cannot blow the prompt budget.
 */
export function previousFileExcerpt(content: string): string {
  if (content.length <= 30_000) return content;
  const headClose = content.search(/<\/head\s*>/i);
  if (headClose < 0) return content.slice(0, 30_000);
  const head = content.slice(0, headClose + 7);
  const bodyStart = content.slice(headClose + 7, headClose + 7 + 12_000);
  return `${head}\n<!-- … body continues (excerpt) … -->\n${bodyStart}`;
}

/**
 * Stage 3 + 4 — generate the real multi-file site against the approved plan, then
 * run a self-review pass that rewrites any file that failed the quality contract.
 */
export async function buildPremiumSite(opts: {
  prompt: string;
  analysis?: BriefAnalysis | null;
  planSteps?: string[];
  previousFiles?: GeneratedFile[];
  name: string;
  modelId?: string;
  /** The run's fallback chain (primary excluded): draft attempts rotate onto these. */
  fallbackModelIds?: string[];
  isGame?: boolean;
  gameDimension?: GameDimension;
  gameTechniques?: string[];
  /** Power Mode: run a second Mistral Codestral refinement pass over the draft. */
  powerMode?: boolean;
  onStage?: (stage: "draft" | "refine", status: "running" | "done", detail?: string) => void;
  /**
   * Incremental persistence (non-game flow): invoked the moment each file
   * has been generated, so the caller can write it to durable storage
   * immediately instead of waiting for the whole set. A throw is caught and
   * logged — it never kills generation.
   */
  onFile?: (file: { path: string; content: string }) => Promise<void> | void;
}): Promise<PremiumBuild> {
  // Provider rotation for the draft: the run's fallback chain rides along
  // so a dead or stalled head provider fails over instead of burning the
  // whole build budget on one backend. Candidates are deduped and capped
  // at 3. The PRIMARY resolves eagerly — a throw there fails the build
  // loudly, exactly as before; an unresolvable FALLBACK id is skipped,
  // never fatal.
  const ownsProvider = opts.modelId?.startsWith("byok|") || isFableModelId(opts.modelId);
  const candidateIds: Array<string | undefined> = [];
  for (const id of [opts.modelId, ...(ownsProvider ? [] : (opts.fallbackModelIds ?? []))]) {
    if (id !== undefined && candidateIds.includes(id)) continue;
    candidateIds.push(id);
    if (candidateIds.length >= 3) break;
  }
  const resolvedProviders: Array<{
    modelId: string | undefined;
    provider: ReturnType<typeof getModelProvider>;
  }> = [];
  for (const id of candidateIds) {
    if (resolvedProviders.length === 0) {
      resolvedProviders.push({ modelId: id, provider: getModelProvider(id) });
    } else {
      try {
        resolvedProviders.push({ modelId: id, provider: getModelProvider(id) });
      } catch (err) {
        console.error("[buildPremiumSite] skipping unresolvable fallback provider:", err);
      }
    }
  }
  // Guaranteed-alive last leg. It used to be the flash model — which served
  // this run's classify step moments ago, so it was live right now. But
  // flash rides the project's own Google key, the SAME key the routed
  // deep/gateway legs ride: when that key is dead (402 Payment Required)
  // the "guaranteed" leg dies with them and the run ends at "Building the
  // site…" with zero files. The last leg therefore rides a shared free pool
  // instead — the first usable pool of the ones verified live — so at least
  // one leg never touches the Google key. The pool constructors are called
  // directly (not via getModelProvider): a missing pool key makes
  // getModelProvider silently fall through to the Google-backed gateway
  // path, which would put the dead key right back in as the "pool" leg.
  // Flash stays only as the final fallback when no pool is usable at all.
  // Explicit own-key and Fable picks never silently serve on another backend.
  const poolLastLegs: Array<{
    id: string;
    build: () => ReturnType<typeof getModelProvider> | null;
  }> = [
    { id: "cloudflare", build: cloudflareProvider },
    { id: "pollinations", build: pollinationsProvider },
    { id: "inceptionlabs", build: inceptionLabsProvider },
    { id: "opentyphoon", build: openTyphoonProvider },
    { id: "sarvam", build: sarvamProvider },
    { id: "aion", build: aionProvider },
    { id: "tokenreply", build: tokenReplyProvider },
  ];
  let lastLegAdded = false;
  if (!ownsProvider) {
    for (const leg of poolLastLegs) {
      if (resolvedProviders.some((p) => p.modelId === leg.id)) continue;
      let provider: ReturnType<typeof getModelProvider> | null = null;
      try {
        provider = leg.build();
      } catch (err) {
        console.error("[buildPremiumSite] skipping unresolvable pool last leg:", leg.id, err);
        continue;
      }
      if (!provider) continue;
      resolvedProviders.push({ modelId: leg.id, provider });
      lastLegAdded = true;
      break;
    }
  }
  if (!lastLegAdded && !ownsProvider) {
    try {
      const flash = geminiModel("flash");
      if (!resolvedProviders.some((p) => p.provider === flash)) {
        resolvedProviders.push({ modelId: "flash", provider: flash });
      }
    } catch (err) {
      console.error("[buildPremiumSite] flash fallback leg unavailable:", err);
    }
  }
  // The provider that produced the draft — the Power Mode review pass
  // below stays on it. Starts as the primary; updated on a successful
  // attempt.
  let provider = resolvedProviders[0].provider;
  let draftModelId = opts.modelId;
  const a = opts.analysis;

  const brief = a
    ? `Product type: ${a.productType}
Audience: ${a.audience}
Tone: ${a.tone}
Design direction: ${a.designDirection}
Palette to build the tokens from: ${a.palette.join(", ")}
Pages: ${a.pages.join(", ")}
Sections: ${a.sections.join(", ")}
Files: ${a.files.join(", ")}`
    : "(no analysis available — infer a specific design direction yourself)";

  if (opts.isGame && opts.previousFiles?.some((file) => file.content.length > 100_000)) {
    throw new Error("The existing game is too large for a complete rewrite. Read it in chunks and use apply_patch for focused changes.");
  }
  const previous = opts.previousFiles?.length
    ? `\n\nThis is an EDIT of an existing project. Current files (keep what works, apply only the requested change, and return EVERY file the project should end with):\n${opts.previousFiles
        .map((f) => `--- ${f.path} ---\n${opts.isGame ? f.content : previousFileExcerpt(f.content)}`)
        .join("\n\n")}`
    : "";

  const prompt = `Build "${opts.name}".

Request: """${opts.prompt}"""

Approved plan:
${(opts.planSteps ?? a?.steps ?? []).map((s, i) => `${i + 1}. ${s}`).join("\n") || "(none)"}

Design brief:
${brief}${previous}`;

  opts.onStage?.("draft", "running", "Drafting the project");
  let files: { path: string; content: string }[] = [];
  const failedFiles: string[] = [];

  if (opts.isGame) {
    // ---- Game flow: a game is ONE self-contained index.html, so the
    // single-call draft below is the right shape for it (300s timeout,
    // provider rotation included). Sites no longer generate this way —
    // see the per-file flow in the else branch.
    const dimension = opts.gameDimension ?? detectGameDimension(opts.prompt);
    const dimensionRules = dimension === "3d"
      ? `Build a real 3D game with the platform's same-origin Three.js module. Use <script type="importmap">{"imports":{"three":"${THREE_VENDOR_PATH}"}}</script> and import * as THREE from "three" in a module script. Build visible 3D characters and environments; implement camera, lighting, collision and responsive input. Never replace the requested 3D world with a Canvas 2D game.`
      : "Build a 2D game using HTML Canvas 2D.";
    const system =
      `You are the Black Whole Game Builder Agent, an elite browser game engineer.
Return a SINGLE self-contained HTML file ("index.html") as one file block in the output format below, with all CSS inline inside <style> and all JS inline inside <script>.
ZERO external network assets: NO external CDNs, images, audio files or fonts.
${dimensionRules}
${opts.gameTechniques?.length ? `Relevant game techniques:\n${opts.gameTechniques.join("\n")}` : ""}
Build a playable browser game with a fixed-timestep game loop, keyboard/mouse/touch controls, sound, progression and appropriate win/game over states.
${GAME_BUILD_RULES}` + FILE_FORMAT_INSTRUCTIONS;
    let lastErr: unknown = null;
    // Up to 3 attempts, rotating across the resolved providers: attempt 0 on
    // the primary, later attempts on the fallbacks, wrapping back to the
    // primary when the chain runs out. This loop used to retry twice on the
    // SAME provider, so one stalled backend burned 2 × 300s inside a single
    // tool call and the run died with it.
    for (
      let attempt = 0;
      attempt < Math.min(resolvedProviders.length, 4) && files.length === 0;
      attempt++
    ) {
      const entry = resolvedProviders[attempt % resolvedProviders.length];
      try {
        const buildResult = streamText({
          model: entry.provider,
          // A stalled pool stream must fail (and be retried / refunded), never
          // hang the run forever at "Building the site…".
          abortSignal: AbortSignal.timeout(300_000),
          maxOutputTokens: OUTPUT_TOKEN_CAP,
          providerOptions: getModelProviderOptions(entry.modelId) as any,
          system,
          prompt:
            attempt === 0
              ? prompt
              : prompt +
                "\n\nIMPORTANT: the previous reply could not be used. Reply with ONLY the file blocks in the exact ===FILE: <path>=== format from the system instructions — no JSON, no code fences, no commentary.",
        });
        const text = await buildResult.text;
        files = parseDelimitedFiles(text).filter((f) => f.path && f.content);
        if (files.length === 0) {
          console.error(
            `[buildPremiumSite] attempt ${attempt + 1} produced no file blocks (${text.length} chars)`,
          );
        } else {
          // The review pass audits the draft on the provider that made it.
          provider = entry.provider;
          draftModelId = entry.modelId;
        }
      } catch (err) {
        lastErr = err;
        console.error(`[buildPremiumSite] generation attempt ${attempt + 1} failed:`, err);
      }
    }
    if (files.length === 0) {
      if (lastErr) return throwDescribedAiError(lastErr, opts.modelId);
      throw new Error("The build returned no files.");
    }
  } else {
    // ---- Per-file generation (sites) --------------------------------
    // The monolith this replaces streamed EVERY file in one call with a
    // 300s timeout. Free-pool providers are SLOW rather than dead, so a
    // full multi-file draft regularly outlived the caller's 600s stream
    // cap and EVERYTHING was lost. Generating file by file bounds each
    // attempt to 150s, and onFile persists each file the moment it
    // exists — a cut stream now loses at most the file in flight. A
    // whole-draft budget (below) also bounds the loop itself: when it is
    // spent, the remaining files are deferred to the caller's write_file
    // follow-ups instead of burning the rest of the stream in here.
    const rawList = a?.files?.length
      ? a.files
      : ["index.html", "styles.css", "script.js"];
    const seenPaths = new Set<string>();
    const orderedPaths: string[] = [];
    // Entry + shared assets first (index.html, styles.css, script.js),
    // then the remaining analysis files in their own order, deduped.
    for (const p of ["index.html", "styles.css", "script.js", ...rawList]) {
      const path = (p ?? "").trim();
      if (!path || seenPaths.has(path)) continue;
      seenPaths.add(path);
      orderedPaths.push(path);
    }
    const entryPath = orderedPaths[0];
    const indexPath =
      orderedPaths.find((p) => /(^|\/)index\.html?$/i.test(p)) ?? entryPath;
    const generated = new Map<string, string>();
    // Sticky provider cursor: each file starts on the provider that
    // delivered the previous file (a backend that just worked is the most
    // likely to work again); its one retry moves to the NEXT provider in
    // the rotation instead of hammering the same stalled one.
    let providerIdx = 0;
    let lastErr: unknown = null;
    // Whole-draft wall-clock budget. The caller's stream is capped at
    // ~600s and the analysis step has already spent part of it; if slow
    // providers burn the rest inside this one tool call, the run is cut
    // with nothing to show. Once the budget is spent, every remaining
    // non-entry file is reported via failedFiles and the partial set
    // (already persisted through onFile) ships — the agent writes the
    // missing files itself in the same run. The entry file is exempt:
    // without it there is no site at all, so it always gets its attempts.
    const genStart = Date.now();
    const GEN_BUDGET_MS = 360_000;

    const fileSystem = (path: string) =>
      `You are Black Whole, a senior product engineer who ships premium marketing sites.
You are writing ONE file of a multi-file project: ${path}. Every other file is written in its own separate step — reply with ONLY the complete raw content of ${path}: no file-block delimiters, no JSON, no code fences, no commentary before or after.
The project is multi-file: index.html is the entry point and links siblings with relative paths (<link rel="stylesheet" href="styles.css">, <script src="script.js"></script>); all CSS lives in styles.css and all JS lives in script.js — no inline <style> or inline <script> blocks in HTML files.
${PREMIUM_BUILD_RULES}`;

    for (const path of orderedPaths) {
      if (path !== entryPath && Date.now() - genStart > GEN_BUDGET_MS) {
        failedFiles.push(path);
        console.error(
          `[buildPremiumSite] ${path}: generation budget spent — deferring to the agent's own write_file`,
        );
        continue;
      }
      // Sibling context: every later file is written against the finished
      // index.html so nav, design tokens and class names line up across
      // the whole set (styles.css and script.js included).
      const sibling = path !== indexPath ? generated.get(indexPath) : undefined;
      const filePrompt = `Build "${opts.name}".

Request: """${opts.prompt}"""

Approved plan:
${(opts.planSteps ?? a?.steps ?? []).map((s, i) => `${i + 1}. ${s}`).join("\n") || "(none)"}

Design brief:
${brief}${previous}

Project files (the complete set — you are writing ONLY ${path} now): ${orderedPaths.join(", ")}
${sibling ? `\n${indexPath} has already been written — match its structure, navigation and class names exactly:\n--- ${indexPath} ---\n${previousFileExcerpt(sibling)}\n` : ""}
Write the complete raw content of ${path} now — nothing else.`;
      let content: string | null = null;
      // The entry file is existential (no entry, no site), so it gets a
      // third attempt across the rotation; every other file gets two.
      const maxAttempts = path === entryPath ? Math.min(resolvedProviders.length, 4) : 2;
      for (let attempt = 0; attempt < maxAttempts && content === null; attempt++) {
        if (
          attempt > 0 &&
          path !== entryPath &&
          Date.now() - genStart > GEN_BUDGET_MS
        ) {
          console.error(
            `[buildPremiumSite] ${path}: generation budget spent before retry — deferring to the agent's own write_file`,
          );
          break;
        }
        const entry =
          resolvedProviders[(providerIdx + attempt) % resolvedProviders.length] ??
          resolvedProviders[0];
        try {
          const result = streamText({
            model: entry.provider,
            // One file is a bounded unit of work: 150s is generous for a
            // single file and keeps a stalled provider from eating the
            // caller's whole budget the way the 300s monolith did.
            abortSignal: AbortSignal.timeout(150_000),
            maxOutputTokens: OUTPUT_TOKEN_CAP,
            providerOptions: getModelProviderOptions(entry.modelId) as any,
            system: fileSystem(path),
            prompt:
              attempt === 0
                ? filePrompt
                : filePrompt +
                  `\n\nIMPORTANT: the previous reply could not be used. Reply with ONLY the raw content of ${path} — no file-block delimiters, no JSON, no code fences, no commentary.`,
          });
          const text = await result.text;
          // Tolerate a model that answers in the old block format anyway.
          let cleaned: string;
          if (text.includes("===FILE:")) {
            const blocks = parseDelimitedFiles(text);
            cleaned =
              (blocks.find((b) => b.path === path) ?? blocks[0])?.content ?? "";
          } else {
            cleaned = stripWrappingCodeFence(text);
          }
          if (cleaned.trim()) {
            content = cleaned;
            providerIdx = resolvedProviders.indexOf(entry);
            // The review pass audits the build on the provider that made
            // the last file.
            provider = entry.provider;
            draftModelId = entry.modelId;
          } else {
            console.error(
              `[buildPremiumSite] ${path}: attempt ${attempt + 1} returned no usable content (${text.length} chars)`,
            );
          }
        } catch (err) {
          lastErr = err;
          console.error(
            `[buildPremiumSite] ${path}: attempt ${attempt + 1} failed:`,
            err,
          );
        }
      }
      if (content === null) {
        if (path === entryPath) {
          // No entry file means no site at all: fail exactly like the old
          // total-generation failure instead of shipping a headless set.
          if (lastErr) return throwDescribedAiError(lastErr, opts.modelId);
          throw new Error("The build returned no files.");
        }
        // One missing file must not kill the whole build: record it and
        // move on — the caller persists the partial set and the agent is
        // told to write the missing files itself.
        failedFiles.push(path);
        console.error(
          `[buildPremiumSite] ${path}: failed on every provider — continuing without it`,
        );
        continue;
      }
      const file = { path, content };
      files.push(file);
      generated.set(path, content);
      if (opts.onFile) {
        try {
          await opts.onFile(file);
        } catch (err) {
          // LOUD on purpose: this file now exists only in the returned
          // set, not in durable storage — the caller's end-of-build path
          // no longer re-inserts files onFile accepted, so a silent
          // failure here would lose the file without a trace.
          console.error(
            `[buildPremiumSite] onFile persistence FAILED for ${path} — file is NOT in durable storage:`,
            err,
          );
        }
      }
    }
  }
  opts.onStage?.("draft", "done", `${files.length} file(s) drafted`);

  // ---- Self-review — Power Mode only.
  // The audit resends every file and often rewrites the whole project: a full
  // second generation that doubles quota and wall time. Standard runs skip it
  // and ship the draft directly; Power Mode keeps the full QA pass.
  let issues: string[] = [];
  if (opts.powerMode) {
    try {
      const reviewResult = streamText({
        model: provider,
        abortSignal: AbortSignal.timeout(240_000),
        output: Output.object({ schema: reviewSchema }),
        providerOptions: getModelProviderOptions(draftModelId) as any,
        system: opts.isGame
          ? `You are a strict game quality and feel reviewer. Audit the game code against this contract and list only real problems in the code.
${GAME_BUILD_RULES}
Check for: fixed-timestep loop, canvas scaling, audio context unlock on user gesture, on-screen touch controls, score persistence, restart without page reload.
Return the corrected FULL content in fixedFiles for every file that needed a change. Return an empty fixedFiles array when the game already passes.`
          : `You are a strict design/QA reviewer. Audit the project against this contract and list only real problems you can see in the code.
${PREMIUM_BUILD_RULES}
Check for: placeholder or lorem copy, missing design tokens, low contrast, empty or duplicated sections, broken relative links between pages, missing meta/OG tags, missing alt text, mobile overflow, dead buttons.
Return the corrected FULL content in fixedFiles for every file that needed a change. Return an empty fixedFiles array when the project already passes.`,
        prompt: files.map((f) => `--- ${f.path} ---\n${previousFileExcerpt(f.content)}`).join("\n\n"),
      });
      const review = await reviewResult.output;
      issues = review.issues ?? [];
      for (const fixed of review.fixedFiles ?? []) {
        if (!fixed.path || !fixed.content) continue;
        const i = files.findIndex((f) => f.path === fixed.path);
        if (i >= 0) files[i] = fixed;
        else files.push(fixed);
      }
    } catch (err) {
      // A failed review must never fail the build — the files are already real.
      console.error("[buildPremiumSite] review pass failed:", err);
    }
  }

  // ---- Power Mode: a second, independent refinement pass by Mistral Codestral. ----
  let refineNotes: string[] | undefined;
  let refineSkipped: string | undefined;
  if (opts.powerMode) {
    opts.onStage?.("refine", "running", "Codestral refinement pass");
    const { refineWithMistral } = await import("./power-mode.server");
    const refined = await refineWithMistral(files, { prompt: opts.prompt });
    files = refined.files;
    refineNotes = refined.notes;
    refineSkipped = refined.skippedReason;
    opts.onStage?.(
      "refine",
      "done",
      refined.ran
        ? refined.notes.length
          ? `${refined.notes.length} fix(es) applied`
          : "no changes needed"
        : (refined.skippedReason ?? "skipped"),
    );
  }

  return { files, html: assembleHtml(files), issues, refineNotes, refineSkipped, failedFiles };
}
