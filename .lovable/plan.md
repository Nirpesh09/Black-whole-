# Make Warp agents work like Lovable

Goal: both agents (Superagent and the project/normal agent) stop feeling like a chatbot with tools and start behaving like Lovable: understand the request deeply, ask the right questions, show a real plan you approve, then build a genuinely premium multi-page site — and let you push the result to your own GitHub repo.

## 1. Deep prompt analysis (new first step of every build)

Before any code is written the agent runs an analysis pass that extracts:
product type, audience, tone, brand feel, required pages/sections, content needs, and what is still unknown.

If anything material is unknown, it asks **one** question card with 2-3 concrete tappable options (not a wall of text), the way Lovable does. Answers are remembered for the rest of the thread.

## 2. Plan card with Approve / Edit

The agent then streams a structured plan into the chat:

```text
Plan — Bakery landing site
  Design direction  Warm editorial, cream + espresso, serif display
  Pages             Home, Menu, Story, Order
  Sections          Hero, signature bakes, story strip, hours/map, order CTA
  Files             index.html, about.html, styles.css, script.js, assets
  [ Approve & build ]   [ Edit plan ]
```

Nothing is written until you press Approve. "Edit plan" lets you type a change and the plan regenerates.

## 3. Premium output, not template output

The build step is rewritten so every generated site gets:

- A real design system first (CSS custom properties: palette, type scale, spacing, radii, shadows, motion tokens) generated per project — no two projects look the same, no default purple-on-white.
- Multi-page output with shared header/footer, real copy written for the business (never lorem/placeholder), and real imagery sourced through the existing image pipeline.
- Responsive layout, hover/scroll motion, accessible contrast, semantic HTML, meta/OG tags, favicon.
- A self-review pass: after generation the agent inspects its own files against a quality checklist (contrast, empty sections, broken links, mobile overflow, placeholder text) and fixes issues before reporting done.

## 4. Lovable-style thinking and working UI

Rework the streaming UI in both agents so it mirrors the real work:

- Thinking phase: shimmer status that names the actual task ("Analyzing your prompt", "Researching bakeries", "Designing the palette").
- Working phase: a live step list where each real tool call appears as its own row with spinner → green check, elapsed time, and the concrete subject ("Writing styles.css", "Opening warpai.lovable.app").
- File rows stream as each file is really written, with size, and stay as a collapsible "Built 7 files" panel after the turn.
- Errors show as a red row with the real message and a Retry action, never a silent success.

Every button in these surfaces gets a real behavior: stop, retry, edit plan, open file, preview, publish, connect GitHub.

## 5. GitHub button — push to your own repo

- "Connect GitHub" in the workspace header and in Settings, using GitHub OAuth so each user connects their **own** account.
- After connecting: "Push to GitHub" creates a new repo under your account and commits all project files; later pushes commit changes to the same repo with a message describing the change.
- Repo link shown in the workspace, disconnect available in Settings.

## 6. Consistency pass

Superagent and the normal agent share one engine, one prompt architecture, one plan/approve flow, one thinking UI, and one build quality bar — so the cheaper agent is not a downgraded experience.

## Technical notes

- New shared module for the agent brain (analysis → clarify → plan → build → self-review) used by both `src/routes/api/agent-chat.ts` and `src/routes/api/build-chat.ts`, streamed as custom SSE data parts (`data-analysis`, `data-plan`, `data-step`, `data-file`, `data-review`).
- Plan approval persists on the message so it survives reload; build only runs after an approve event.
- Build tool rewritten to emit a design-token stylesheet plus multi-page files, each written to durable project storage before success is reported.
- GitHub: OAuth app credentials stored as secrets, token per user in a new `user_github` table (RLS, owner-only), commits performed server-side via `createServerFn` using the GitHub contents/git API.
- UI work in `ThinkingSequence.tsx`, `AgentChat.tsx`, `BuildChat.tsx`, plus a new plan card and GitHub connect components.

This is a large change; it will land as one pass across the engine, the UI, and GitHub.
