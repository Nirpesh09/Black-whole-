// ---------------------------------------------------------------------------
// Black Whole agent — the SKILLBOOK.
//
// A professional engineer is not one skill; they are a shelf of methods they
// reach for without being told. This file is that shelf. It is pure data plus
// two pure functions, so it can be pulled into a system prompt, returned by a
// tool, or rendered in the browser without dragging server code along.
//
// Three things use it:
//   1. armSkills(text)  — reads the user's request and arms the skills that
//      request actually needs (never all of them; a bloated prompt thinks
//      worse, not better).
//   2. skillPromptBlock() — the armed skills' method + proof, injected into
//      the agent's system prompt so it works to a real standard.
//   3. The UI — every armed skill is streamed as a `data-skill` part, so the
//      user watches the agent pick up its tools before it starts.
//
// Nothing here is fabricated at runtime: the agent may also arm skills itself
// with the `use_skills` tool, and that call is what the user sees.
// ---------------------------------------------------------------------------

export type SkillCategory = "engineering" | "quality" | "design" | "growth" | "ops";

export type SkillDef = {
  /** Stable id the agent passes to use_skills. */
  id: string;
  /** Human name shown in the UI and the prompt. */
  name: string;
  category: SkillCategory;
  /** One line: what this skill actually makes the agent do better. */
  teaches: string;
  /** Lowercase words/phrases that arm this skill from a request. */
  triggers: string[];
  /** The ordered method the agent follows once the skill is armed. */
  method: string[];
  /** What must be true before the agent calls the work done. */
  proof: string;
};

export const CATEGORY_LABEL: Record<SkillCategory, string> = {
  engineering: "Engineering",
  quality: "Quality",
  design: "Design",
  growth: "Growth",
  ops: "Operations",
};

export const SKILLBOOK: SkillDef[] = [
  {
    id: "workspace-interaction",
    name: "Workspace interaction",
    category: "design",
    teaches: "Build productive workspaces with clear navigation, accessible settings, and restrained motion.",
    triggers: ["workspace", "settings panel", "agent interface", "dashboard", "replit", "bolt"],
    method: [
      "Map the primary task and keep its editor, conversation, and preview reachable on desktop and mobile.",
      "Group settings by user intent, label controls, and show persisted values with save and error feedback.",
      "Derive progress from actual tool events. Keep pending, running, successful, and failed states distinct.",
      "Use short opacity and transform transitions for state changes. Animate ongoing work only while it runs, and honor reduced motion.",
      "Check keyboard focus, narrow screens, long content, empty projects, and recovery after a failed operation.",
    ],
    proof: "The primary workflow and settings work with keyboard and mobile input, and every completion indicator corresponds to a verified result.",
  },
  {
    id: "resilient-integration",
    name: "Reliable integrations",
    category: "engineering",
    teaches: "Connect external services with explicit configuration, bounded failures, and truthful connection status.",
    triggers: ["connect api", "integration", "connect service", "webhook", "api key"],
    method: [
      "Inspect the existing server integration and authentication boundary before adding a provider.",
      "Validate configuration server-side, keep credentials out of browser responses, and verify the current user owns the resource.",
      "Apply bounded timeouts and retries only to safe operations. Preserve idempotency for writes.",
      "Show missing configuration, authentication failure, rate limits, and successful connection as separate actionable states.",
      "Verify the real request and response contract, and report any unavailable credentials as a setup requirement.",
    ],
    proof: "Configured requests succeed, failure states are actionable, and secrets remain on the server.",
  },
  // ------------------------------------------------- blueprint: platform depth
  {
    id: "entities-rls",
    name: "Entities & access rules",
    category: "engineering",
    teaches: "Model the data, then enforce who can read and write each row in the database itself.",
    triggers: ["entity", "entities", "rls", "row level", "access rule", "permission", "who can see", "who can edit", "tenant", "multi-tenant", "private data"],
    method: [
      "Name each entity, its fields and types, and the relationship between them in plain words.",
      "Decide read and write access per row before writing the rule: owner, team, role, or public.",
      "Remember the asymmetry: reads may compare and test arrays; writes only accept equality, literal lists, inequality with one value, or an ownership condition.",
      "Lock any custom user field an access rule trusts against self-update, or users escalate their own role.",
      "Admin visibility comes from a server-checked role, never from a flag the client can set.",
    ],
    proof: "A real write by the wrong user is refused, and the refusal is quoted.",
  },
  {
    id: "server-functions",
    name: "Server functions & jobs",
    category: "engineering",
    teaches: "Clean status codes, bounded concurrency, real timeouts, and resumable long jobs.",
    triggers: ["function", "endpoint", "webhook", "job", "queue", "cron", "schedule", "background", "batch", "worker", "rate limit"],
    method: [
      "Handle expected 401 and 404 as normal outcomes so they never surface as a false 500.",
      "Validate the payload with a schema and check authorisation on every privileged action.",
      "Bound every external call with a timeout, retry 429 and 5xx with backoff, and cap the loop.",
      "Batch parallel work in small groups and look records up by id list.",
      "For anything long, persist a job row with status, cursor and error count, then resume from the cursor.",
    ],
    proof: "One real request returned its real status, error path included.",
  },
  {
    id: "agent-design",
    name: "In-app agents & workflows",
    category: "ops",
    teaches: "Turn a data event into an analysis, a write-back, or a notification a human can act on.",
    triggers: ["agent", "workflow", "automation", "trigger", "notify", "digest", "enrich", "summarize automatically"],
    method: [
      "Pick the pattern: trigger then write back, trigger then notify, schedule then summarize, enrich then store, or parse then structure.",
      "Give the agent the narrowest tool set that finishes the task, and a written instruction it can follow without you.",
      "Handle the failure path explicitly: what the agent writes when it cannot decide, and who hears about it.",
      "Keep long runs inside the chunk, log, resume pattern with a job record.",
    ],
    proof: "One real event produced one real record or message, visible end to end.",
  },
  {
    id: "approval-guards",
    name: "Approval guards",
    category: "quality",
    teaches: "Stop at irreversible actions and show the blast radius first.",
    triggers: ["delete", "drop", "truncate", "send email", "send sms", "invite", "bulk", "all users", "production", "migrate", "irreversible"],
    method: [
      "Classify the action: reversible, destructive, or outward-facing.",
      "For destructive or outward-facing work, preview the exact scope and count before executing.",
      "Prefer the reversible form: soft delete, dry run, draft, staged migration.",
      "Confirm once, then act; never ask again for the same approval within the turn.",
    ],
    proof: "The scope was shown and the action executed exactly once.",
  },
  {
    id: "build-verification",
    name: "Build verification",
    category: "quality",
    teaches: "Prove the change compiles, passes checks, and is visible in the running app.",
    triggers: ["verify", "build", "typecheck", "type check", "lint", "test", "deploy", "ship", "make sure it works"],
    method: [
      "Run the real build and read the real output; quote the first failing line if it fails.",
      "Run the type check and lint, and fix what they report instead of suppressing it.",
      "Open the actual page or call the actual endpoint to confirm behaviour, not just compilation.",
      "Report the commands, the results, and anything that could not run here.",
    ],
    proof: "Build and checks pass, and the behaviour was observed working.",
  },
  // ------------------------------------------------------------- engineering
  {
    id: "debugging",
    name: "Debugging",
    category: "engineering",
    teaches: "Reproduce the fault, read the real error, bisect to the cause, then prove the fix.",
    triggers: ["bug", "broken", "not working", "doesn't work", "error", "crash", "fails", "failing", "blank", "wrong", "fix", "issue", "stuck", "undefined", "500", "404"],
    method: [
      "Restate the failure as one testable sentence: exact input, exact state, exact wrong output.",
      "Reproduce it yourself with the real tool — run the code, open the page, call the endpoint. Never debug from the description alone.",
      "Read the first failing frame of the real error and quote it before forming a theory.",
      "Bisect: halve the code, inputs or steps each round until one minimal input still fails.",
      "Fix the cause, not the symptom, then re-run the exact check that failed at the start.",
    ],
    proof: "The original failing check now passes, shown with the real command output.",
  },
  {
    id: "testing",
    name: "Testing",
    category: "engineering",
    teaches: "Cover the paths that matter, including the ones users actually hit.",
    triggers: ["test", "tests", "unit test", "coverage", "regression", "assert", "spec", "vitest", "jest", "playwright"],
    method: [
      "List the behaviours that would hurt if they broke: the money path, the auth path, the save path.",
      "For each, write the smallest test that fails for the right reason first, then make it pass.",
      "Cover the edges, not just the happy path: empty, huge, missing, duplicated, unauthorised.",
      "Run the suite and read the real output; a green suite you did not run is not evidence.",
    ],
    proof: "The suite runs and passes, with the command output quoted.",
  },
  {
    id: "refactor",
    name: "Refactoring",
    category: "engineering",
    teaches: "Improve structure without changing behaviour, one provable step at a time.",
    triggers: ["refactor", "clean up", "simplify", "rewrite", "restructure", "duplicate", "technical debt", "tidy"],
    method: [
      "Pin the current behaviour first: what must stay identical, and how you will check it.",
      "Find every caller of the symbol you are about to move or rename.",
      "Change in small steps that each keep the app working, not one big rewrite.",
      "Delete the old path completely — a refactor that leaves both versions behind is a bug factory.",
    ],
    proof: "The behaviour check still passes and the dead code is gone.",
  },
  {
    id: "api-integration",
    name: "API integration",
    category: "engineering",
    teaches: "Read the real contract, handle every failure mode, never invent a field.",
    triggers: ["api", "endpoint", "integration", "webhook", "rest", "graphql", "fetch", "third-party", "connect to"],
    method: [
      "Read the provider's real documentation for the endpoint, auth scheme and exact response shape.",
      "Call it once for real and read the actual payload before writing a parser.",
      "Handle the failure modes explicitly: 4xx, 5xx, timeout, empty body, rate limit.",
      "Keep credentials in secrets, never in source, and never log a token.",
    ],
    proof: "A real request returned a real, parsed response, with the status quoted.",
  },
  {
    id: "data-modeling",
    name: "Data modelling",
    category: "engineering",
    teaches: "Design the shape of the data before the shape of the screen.",
    triggers: ["database", "schema", "table", "entity", "model", "sql", "relation", "migration", "supabase", "postgres"],
    method: [
      "Name the entities and the relationship between them (one-to-many, many-to-many) in plain words first.",
      "Define the columns, their types and which are required, before any UI.",
      "Decide the access rule: who may read and write each row, and enforce it at the database.",
      "Write the migration so it can run on live data without losing any.",
    ],
    proof: "The schema exists and a real read/write against it succeeded.",
  },
  {
    id: "auth-security",
    name: "Auth & security",
    category: "engineering",
    teaches: "Protect the money path: real sessions, hashed secrets, validated input.",
    triggers: ["auth", "login", "signup", "password", "session", "token", "permission", "security", "secure", "vulnerability", "xss", "csrf", "injection", "leak"],
    method: [
      "Identify the trust boundary: what is attacker-controlled and what is not.",
      "Validate every input on the server with an explicit schema, never trust the client.",
      "Check authorisation on every privileged action — being logged in is not being allowed.",
      "Keep secrets encrypted and out of the client bundle, logs and error messages.",
    ],
    proof: "The unauthorised path is refused, with the real response quoted.",
  },
  {
    id: "performance-engineering",
    name: "Performance engineering",
    category: "engineering",
    teaches: "Measure first, then remove the actual bottleneck.",
    triggers: ["slow", "performance", "lag", "laggy", "timeout", "heavy", "optimise", "optimize", "speed up", "memory", "bundle size"],
    method: [
      "Measure the real cost before changing anything: the timing, the payload size, the query count.",
      "Name the single biggest contributor and fix that one first.",
      "Re-measure the same way and compare numbers, not impressions.",
      "Keep a budget: if it regresses, that is a bug.",
    ],
    proof: "Before and after numbers from the same measurement, quoted.",
  },
  {
    id: "observability",
    name: "Error handling & observability",
    category: "engineering",
    teaches: "Fail loudly, recover gracefully, and leave a trail you can read.",
    triggers: ["error handling", "logging", "monitoring", "observability", "try catch", "retry", "fallback", "alerting", "sentry"],
    method: [
      "For every call that can fail, decide: retry, fall back, or surface it to the user.",
      "Never swallow an error silently; log the real message with enough context to act on it.",
      "Make the user-facing message honest and actionable, without leaking internals.",
      "Verify the failure path actually works by triggering it once.",
    ],
    proof: "The failure path was triggered and produced the intended behaviour and log.",
  },
  {
    id: "git-workflow",
    name: "Version control",
    category: "engineering",
    teaches: "Small, honest, revertible steps with messages a stranger can read.",
    triggers: ["git", "commit", "branch", "merge", "revert", "checkpoint", "undo", "rollback", "conflict"],
    method: [
      "Keep each change focused on one intent so it can be reviewed and reverted alone.",
      "Write the message as what changed and why, in the imperative.",
      "Check the diff before committing — never commit a file you did not read.",
      "If a change is risky, keep the previous working state recoverable first.",
    ],
    proof: "The diff contains only the intended change, and the previous state is recoverable.",
  },
  {
    id: "deployment",
    name: "Deployment & release",
    category: "engineering",
    teaches: "Ship the built artifact and prove the live thing works.",
    triggers: ["deploy", "publish", "release", "production", "go live", "hosting", "domain", "dns", "build"],
    method: [
      "Build the real production artifact and read the build output for errors.",
      "Check the environment the live app needs: variables, secrets, URLs, database target.",
      "Deploy, then open the live URL and exercise the real user path, not just the homepage.",
      "Confirm the change is actually live (the asset hash or the visible content changed).",
    ],
    proof: "The live URL serves the new version, verified by inspecting the deployed response.",
  },

  // ----------------------------------------------------------------- quality
  {
    id: "accessibility",
    name: "Accessibility",
    category: "quality",
    teaches: "Build for keyboard, screen reader and contrast, not just the mouse.",
    triggers: ["accessibility", "a11y", "wcag", "screen reader", "keyboard", "contrast", "aria", "alt text", "focus", "inclusive"],
    method: [
      "Every interactive element must be reachable and operable by keyboard, with a visible focus ring.",
      "Give images real alt text (or empty alt for decoration) and buttons real accessible names.",
      "Check colour contrast against WCAG AA for text and controls.",
      "Use semantic elements and landmarks before reaching for ARIA.",
    ],
    proof: "The flow was completed with the keyboard alone, and contrast was checked.",
  },
  {
    id: "web-performance",
    name: "Web performance",
    category: "quality",
    teaches: "Hit Core Web Vitals: fast first paint, no jank, no layout shift.",
    triggers: ["core web vitals", "lcp", "cls", "inp", "pagespeed", "lighthouse", "first paint", "load time", "flicker"],
    method: [
      "Measure the real page (mobile, throttled) and note LCP, CLS and INP.",
      "Fix the largest cause first: hero image weight, blocking script, unshaped media.",
      "Reserve space for media and fonts so nothing shifts after paint.",
      "Re-measure on the same device profile and compare.",
    ],
    proof: "Fresh measurements from the same tool, before and after.",
  },
  {
    id: "seo",
    name: "SEO & metadata",
    category: "quality",
    teaches: "Make the page legible to crawlers and shareable in a link preview.",
    triggers: ["seo", "meta", "metadata", "open graph", "og image", "sitemap", "robots", "ranking", "search engine", "title tag"],
    method: [
      "Give every page a unique, honest title and description.",
      "One H1 per page, and a heading order that describes the structure.",
      "Add Open Graph and Twitter card tags with a real image so links preview correctly.",
      "Make sure the content is in the served HTML, not only injected by script.",
    ],
    proof: "The served HTML contains the tags and the preview renders.",
  },
  {
    id: "responsive",
    name: "Responsive layout",
    category: "quality",
    teaches: "Design the small screen first; let content set the breakpoints.",
    triggers: ["responsive", "mobile", "tablet", "breakpoint", "small screen", "flex", "grid layout", "viewport"],
    method: [
      "Start from the narrowest width and let content push the breakpoints, not device names.",
      "Use fluid units and intrinsic layout before fixed pixels.",
      "Test at the extremes: 320px, a very wide screen, and with long text.",
      "Check nothing overflows horizontally and no tap target is too small.",
    ],
    proof: "The layout was checked at 320px and a wide viewport with real content.",
  },
  {
    id: "i18n",
    name: "Internationalisation",
    category: "quality",
    teaches: "Text, dates, numbers and layout that survive another language.",
    triggers: ["translate", "translation", "i18n", "localisation", "localization", "language", "rtl", "arabic", "locale", "multi-language"],
    method: [
      "Keep every user-facing string out of the layout code, in one place per language.",
      "Never build a sentence by concatenating fragments; use a whole-message pattern.",
      "Format dates, numbers and currency by locale, not by hardcoded pattern.",
      "Check the layout with longer text and, where relevant, right-to-left direction.",
    ],
    proof: "The UI renders correctly in the second language with real strings.",
  },

  // ------------------------------------------------------------------ design
  {
    id: "design-system",
    name: "Design system",
    category: "design",
    teaches: "One scale of colour, type, space and radius — used everywhere, by intent.",
    triggers: ["design system", "style guide", "theme", "tokens", "palette", "typography", "spacing", "brand", "dark mode", "consistent"],
    method: [
      "Choose the scale once: colour roles, a type ramp, a spacing step and a radius.",
      "Apply values by intent (surface, muted, accent), never as one-off hex codes.",
      "Build the shared primitives first, then compose pages from them.",
      "Check the dark and light surfaces both, and the focus and disabled states.",
    ],
    proof: "No hardcoded one-off values remain where a token exists.",
  },
  {
    id: "animation",
    name: "Motion & animation",
    category: "design",
    teaches: "Motion that explains the interface, at the right duration and curve.",
    triggers: ["animate", "animation", "motion", "transition", "hover effect", "framer", "gsap", "parallax", "scroll reveal", "micro-interaction", "loading animation"],
    method: [
      "Decide what each motion explains: where something came from, or what changed.",
      "Keep durations short (150–400ms for UI) and use one consistent easing family.",
      "Animate transform and opacity, not layout properties that force reflow.",
      "Respect prefers-reduced-motion: the interface must work with motion off.",
    ],
    proof: "The motion plays smoothly and the reduced-motion path is honoured.",
  },
  {
    id: "ux-copy",
    name: "Interface copy",
    category: "design",
    teaches: "Words that say what happens, in the user's language, at the right moment.",
    triggers: ["copy", "copywriting", "wording", "label", "microcopy", "headline", "tagline", "placeholder", "error message"],
    method: [
      "Lead with what the user gets, not what the feature is called internally.",
      "Buttons say the action; errors say what happened and how to fix it.",
      "Cut every word that does not earn its place; no filler, no lorem ipsum.",
      "Keep one voice across empty, loading, success and error states.",
    ],
    proof: "Every state has real copy, and no placeholder text remains.",
  },
  {
    id: "image-generation",
    name: "Image generation",
    category: "design",
    teaches: "Art-direct a real generated image that fits the page and shows it to the user.",
    triggers: ["image", "picture", "photo", "illustration", "logo", "icon", "artwork", "hero image", "visual", "generate an image", "graphic", "thumbnail", "banner"],
    method: [
      "Write the brief as a real art direction: subject, composition, lighting, palette, style, and what to avoid.",
      "Generate it for real and look at the result before placing it.",
      "Place it where it helps the page and give it honest alt text.",
      "Show the image to the user with its prompt so they can see what was made.",
    ],
    proof: "The generated image is visible in the run and placed on the page with alt text.",
  },

  // ------------------------------------------------------------------ growth
  {
    id: "conversion",
    name: "Conversion & landing pages",
    category: "growth",
    teaches: "One clear promise, one clear action, proof underneath.",
    triggers: ["landing page", "convert", "conversion", "cta", "signup", "funnel", "pricing page", "lead", "waitlist"],
    method: [
      "State the single promise the page makes in one sentence before designing it.",
      "Put one primary action above the fold, repeated at natural decision points.",
      "Answer the top three objections with real proof, not adjectives.",
      "Remove anything that competes with the primary action.",
    ],
    proof: "The page has one clear promise, one primary action and real proof.",
  },
  {
    id: "analytics",
    name: "Analytics & measurement",
    category: "growth",
    teaches: "Decide the question first, then instrument only what answers it.",
    triggers: ["analytics", "tracking", "metrics", "events", "measure", "funnel tracking", "gtag", "posthog", "conversion rate"],
    method: [
      "Name the decision this data will inform before adding any event.",
      "Track the few events that answer it, with a consistent naming scheme.",
      "Verify each event fires once, with the right properties, by triggering it.",
      "Never send personal data you would not want to explain.",
    ],
    proof: "The events fired for real and the payload was inspected.",
  },

  // --------------------------------------------------------------------- ops
  {
    id: "research",
    name: "Research & sourcing",
    category: "ops",
    teaches: "Answer from the primary source, quote it, and say what is uncertain.",
    triggers: ["research", "find out", "compare", "best", "which is better", "documentation", "docs", "how does", "latest", "current"],
    method: [
      "Go to the primary source: the official docs, the repo, the live page — not a summary of it.",
      "Quote the exact line or value you relied on, with where it came from.",
      "Check the date; a fast-moving tool's answer expires.",
      "Separate what you verified from what you are inferring.",
    ],
    proof: "The claim is backed by a quoted primary source the user can open.",
  },
  {
    id: "documentation",
    name: "Documentation",
    category: "ops",
    teaches: "Write down what the next person needs, where they will look for it.",
    triggers: ["document", "documentation", "readme", "comment", "explain the code", "guide", "instructions", "docs page"],
    method: [
      "Write for the reader who arrives with no context and one task.",
      "Start with how to run it, then how it works, then why it is built this way.",
      "Show a real example that works, copied from a run you did.",
      "Keep it beside the code it describes so it does not drift.",
    ],
    proof: "A new reader can complete the task using only the document.",
  },
  {
    id: "incident",
    name: "Incident response",
    category: "ops",
    teaches: "Stop the bleeding, then find the cause, then prevent the repeat.",
    triggers: ["outage", "down", "incident", "urgent", "production issue", "users affected", "critical", "emergency", "data loss"],
    method: [
      "Establish the real impact first: what is broken, for whom, since when.",
      "Stabilise before diagnosing: roll back or disable the last risky change if that restores service.",
      "Then find the true cause with evidence, not the nearest suspect.",
      "Write the prevention so the same failure cannot silently recur.",
    ],
    proof: "Service is restored, verified on the live surface, and the cause is named.",
  },
  {
    id: "planning",
    name: "Planning & decomposition",
    category: "ops",
    teaches: "Turn a vague request into an ordered, testable plan before building.",
    triggers: ["plan", "roadmap", "steps", "architecture", "how would you", "approach", "break down", "strategy"],
    method: [
      "Restate the goal as the outcome the user can see, not the work you will do.",
      "Split it into steps that each end in something checkable.",
      "Order them by dependency and put the riskiest unknown first.",
      "Say what you will not do, so the scope is honest.",
    ],
    proof: "Every step has a completion condition the user can verify.",
  },
  // ------------------------------------------------------- professional sites
  {
    id: "working-site",
    name: "Working sites, not mockups",
    category: "quality",
    teaches: "Every button, link and form on the finished site does something real.",
    triggers: ["website", "landing page", "site", "web page", "homepage", "portfolio", "business site", "shop", "book", "contact"],
    method: [
      "Before writing markup, list every control the page will show: each nav link, each CTA button, each form field.",
      "Give every one a real destination: a page that exists, an #id that exists, a tel:/mailto: link, or a form action.",
      "Forms get data-bw-form=\"contact\" on the <form> tag. The platform then delivers the submission to the owner's inbox — never point a form at a blank action or javascript:void(0).",
      "Internal pages are real files: /about.html, /menu.html, /contact.html. Link them relatively, so they work on the published address.",
      "Never ship placeholder controls: no href=\"#\", no dead <button> without a handler, no 'coming soon' that lies.",
      "Run the link check after the last write and fix every reported dead target.",
    ],
    proof: "Link check reports zero broken links, and each form on the site posts to the platform endpoint.",
  },
  {
    id: "multi-page",
    name: "Real site architecture",
    category: "design",
    teaches: "Structure a site the way a studio would: pages, shared shell, consistent navigation.",
    triggers: ["website", "multi page", "pages", "about", "services", "menu", "pricing page", "blog", "sections"],
    method: [
      "Decide the page set from the business, not the template: home + 2-5 pages that a customer would actually open.",
      "Keep the shell identical across pages (header, nav, footer) so the site feels like one place.",
      "Give every page its own <title> and meta description — a shared title across pages reads as unfinished.",
      "Assets live in /assets and are referenced relatively; never inline a megabyte of base64 into every page.",
      "Add a 404.html that offers the way back home.",
    ],
    proof: "Every nav item resolves to a page with its own title, and the shell matches across pages.",
  },
  {
    id: "pro-craft",
    name: "Professional craft (not AI-looking)",
    category: "design",
    teaches: "Avoid the tells that make a site read as machine-made.",
    triggers: ["professional", "premium", "agency", "real business", "high quality", "beautiful", "editorial", "brand", "custom"],
    method: [
      "Write real copy from the brief: the actual business name, city, prices, hours, phone. No 'Lorem ipsum', no 'Your Company', no 'Innovative solutions for the modern era'.",
      "One type scale, two families at most, a restrained palette of 3-4 colours with a single accent.",
      "Use asymmetry, generous negative space and a clear visual hierarchy instead of centred everything with a purple gradient.",
      "Photography or illustration that matches the business; if there is no image, use typography and colour, not a generic stock gradient blob.",
      "Motion is a detail: 150-300ms transitions that respond to the pointer, never endless floating animation.",
      "Check contrast, tap-target size (44px) and line length (55-75 characters) before calling it done.",
    ],
    proof: "No placeholder text anywhere; palette, type scale and spacing are consistent across pages.",
  },
  {
    id: "site-handoff",
    name: "Site handoff and ownership",
    category: "ops",
    teaches: "Publish the site so the owner can run it themselves afterwards.",
    triggers: ["publish", "deploy", "go live", "domain", "hand off", "handoff", "customize", "edit site", "my site"],
    method: [
      "Publish the file tree, not a screenshot: index.html plus every page and asset.",
      "Tell the owner their address (<name>.blackwhole.online), where to edit files, where form messages land, and how to password-protect the site.",
      "Keep the publish versioned so a bad edit can be rolled back in one click.",
      "State plainly what still needs a manual step — a custom domain needs its DNS record pointed at us.",
    ],
    proof: "The site answers on its published address, and the owner console lists pages, messages and versions.",
  },
];

export const NORMAL_SKILLBOOK: SkillDef[] = [
  ...SKILLBOOK,
  {
    id: "business-reporting",
    name: "Business export analysis",
    category: "ops",
    teaches: "Measure a sales pipeline, order queue or inventory export using saved records.",
    triggers: ["business report", "sales pipeline", "order queue", "inventory export", "repeated ids"],
    method: [
      "Identify the project JSON export, the grouping field and the record identifier.",
      "Run business_report on the saved export. Report row counts, missing fields and repeated ID occurrences.",
      "Identify omitted groups and distinguish the export snapshot from current provider data.",
    ],
    proof: "Cite the project path, record count, grouping field and field-quality counts returned by the tool.",
  },
  {
    id: "worker-recovery",
    name: "Background job recovery",
    category: "engineering",
    teaches: "Keep long-running work recoverable after a disconnect.",
    triggers: ["background job", "background worker", "close the tab", "reattach", "resume a run"],
    method: [
      "Identify the durable job, its owner, its lease and its last saved checkpoint.",
      "Submit once, close the viewer and inspect job progress from a fresh session.",
      "Check that a duplicate delivery has no second effect and a stopped job stays stopped.",
    ],
    proof:
      "Record the same job ID before disconnect and after reconnect, plus the observed terminal state.",
  },
  {
    id: "journey-verification",
    name: "User journey verification",
    category: "quality",
    teaches: "Verify an entire user flow from the interface through persistence.",
    triggers: ["end to end", "end-to-end", "critical flow", "user journey"],
    method: [
      "Choose a user goal, an authorized test project and a concrete success condition.",
      "Exercise the ordinary interface, check the saved result after reload and test the relevant failure state.",
      "Report each observed result and identify any step blocked by a missing integration.",
    ],
    proof:
      "A reproducible sequence records the visible result and which external services were exercised.",
  },
];

export function getSkill(id: string, book = SKILLBOOK): SkillDef | undefined {
  return book.find((skill) => skill.id === id);
}

/**
 * Read a request and arm the skills it actually needs. Matching is on real
 * trigger phrases; when nothing matches, the always-useful engineering core
 * is armed so the agent still works to a standard.
 */
export function armSkills(text: string, limit = 6, book = SKILLBOOK): SkillDef[] {
  const hay = ` ${(text ?? "").toLowerCase()} `;
  const scored: { skill: SkillDef; score: number }[] = [];
  for (const skill of book) {
    let score = 0;
    for (const t of skill.triggers) {
      if (hay.includes(t)) score += t.includes(" ") ? 3 : 2;
    }
    if (score > 0) scored.push({ skill, score });
  }
  scored.sort((a, b) => b.score - a.score || a.skill.id.localeCompare(b.skill.id));

  const armed = scored.slice(0, limit).map((s) => s.skill);
  if (armed.length >= 3) return armed;

  // Guarantee a professional floor: the core engineering method is always on.
  const floor = [
    "planning",
    "debugging",
    "testing",
    "design-system",
    "deployment",
    "accessibility",
  ];
  for (const id of floor) {
    if (armed.length >= Math.min(limit, 4)) break;
    const skill = getSkill(id, book);
    if (skill && !armed.some((a) => a.id === skill.id)) armed.push(skill);
  }
  return armed;
}

/** Compact catalogue for the prompt — what the agent knows it can arm. */
export function skillCatalogue(book = SKILLBOOK): string {
  return book
    .map((s) => `- ${s.id} — ${s.name} (${CATEGORY_LABEL[s.category]}): ${s.teaches}`)
    .join("\n");
}

/** The armed skills expanded into method + proof, for the system prompt. */
export function skillPromptBlock(armed: SkillDef[], book = SKILLBOOK): string {
  if (!armed.length) return "";
  const blocks = armed
    .map(
      (s) =>
        `### ${s.name} [${s.id}]\n${s.method.map((m, i) => `  ${i + 1}. ${m}`).join("\n")}\n  Proof required: ${s.proof}`,
    )
    .join("\n\n");
  return [
    "SKILLS ARMED FOR THIS RUN (the user watches these arm in the UI — work to them):",
    blocks,
    "",
    `You may arm further skills yourself with use_skills if the task turns out to need one. Full skillbook:\n${skillCatalogue(book)}`,
  ].join("\n");
}
