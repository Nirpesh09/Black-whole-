// Black Whole agent — procedure skills ("playbooks").
//
// The Python SKILLS catalogue (superagent-skills.server.ts) is *scripts the agent
// runs*. This file is the other half of a real engineering agent's kit: the
// *method* it follows when it debugs or analyses code. A model that knows the
// tools but not the method jumps straight to a guess and edits the first file it
// suspects; a model that follows a playbook reproduces, narrows, proves and only
// then touches code.
//
// These are pure data — no imports, no side effects — so they can be pulled into
// a system prompt or returned by the use_playbook tool without dragging server
// code into a browser or edge bundle.

export type Playbook = {
  /** Stable id the agent passes to use_playbook. */
  name: string;
  /** When the agent should load this playbook. */
  when: string;
  /** The method, as ordered steps the agent must actually follow. */
  method: string[];
  /** What the agent must be able to show before calling the job done. */
  proof: string;
};

export const DEBUG_PLAYBOOKS: Playbook[] = [
  {
    name: "reproduce_first",
    when: "Anything reported as broken, missing, wrong or 'not opening' — before you change one line.",
    method: [
      "Restate the failure in one testable sentence: the exact input, the exact state, and the exact wrong output.",
      "Make it happen yourself with the real tool for that surface — run the code, open the page, call the endpoint. Never debug from the description alone.",
      "Record what you actually saw (the real error text, status code, blank screen, wrong number), not what you expect to see.",
      "Note the smallest conditions that still produce it: which user, which page, which file, which argument.",
      "If you cannot reproduce it, say so plainly and name what you checked — do not invent a cause.",
    ],
    proof: "You can trigger the failure on demand and quote the real symptom you observed.",
  },
  {
    name: "read_the_real_error",
    when: "A build, typecheck, test, server or runtime error exists — the text is the cheapest evidence you will ever get.",
    method: [
      "Open the actual error output (compiler log, console, server log, stack trace) and read the first failing frame, not the last summary line.",
      "Quote the exact message, the file and the line number before forming any theory.",
      "Distinguish the reported error from the real cause: the first failure in a chain is usually the one to fix; later ones are fallout.",
      "Check whether the error is environmental (missing dependency, wrong config, stale build, expired credential) before assuming it is a code defect.",
      "Fix the cause, then re-run the same command and show the error is gone.",
    ],
    proof: "You quoted the real error, fixed its cause, and the same command now passes.",
  },
  {
    name: "isolate_and_test",
    when: "A defect is confirmed but its cause is not obvious.",
    method: [
      "Split the system at the most convenient boundary: does the input reach this stage? Does this stage return the right output?",
      "Test the suspect piece alone with a tiny input — a single function call, one file, one request — instead of the whole app.",
      "Change exactly one variable per experiment and record what changed.",
      "Halve the search space each round (remove half the code, inputs or steps and see if the fault survives).",
      "Stop when one minimal input still fails — that is your minimal repro, and it names the cause.",
    ],
    proof: "You have a minimal repro: the smallest input or snippet that still fails, and the line it fails at.",
  },
  {
    name: "bisect_regression",
    when: "It used to work and now it does not.",
    method: [
      "Find the last known-good state: an earlier commit, checkpoint, release or deploy that still behaved.",
      "Split the range of change in half, test the middle, and keep the half that contains the fault — repeat until one change remains.",
      "Read only that change and ask what assumption it breaks elsewhere.",
      "Fix the assumption (or the code that relied on it), then re-test both the regression and the case the change was made for.",
    ],
    proof: "You name the single change that introduced the fault and show both the old case and the new case pass.",
  },
  {
    name: "trace_code_path",
    when: "You must understand code you did not write before changing it — 'how does X work', 'why does Y happen'.",
    method: [
      "Start at the real entry point for the user-visible behaviour (route handler, event listener, CLI main), not at a file that sounds related.",
      "Follow the data: where the value is created, every place it is transformed, where it is finally consumed.",
      "Search for every caller of the symbol you plan to change — a shared helper has every caller's requirements, not just yours.",
      "Read the surrounding conventions (naming, error handling, auth, validation) so the change looks native.",
      "Write down the path you traced with file and line before proposing an edit.",
    ],
    proof: "You can name the entry point, the transformation steps and the consumer with file:line references.",
  },
  {
    name: "verify_after_fix",
    when: "You believe a fix is finished — this is the step most agents skip.",
    method: [
      "Re-run the exact check that failed at the start: the same command, request or click path.",
      "Exercise it in the state a real user hits it in (signed in, with data, on the device they use) — not only in an empty or signed-out state.",
      "Look at the result through the surface the user sees, not just your own tool output.",
      "Check the neighbours: the sibling routes, roles, plans or inputs that share the assumption you just changed.",
      "Only then report it fixed — and say which evidence you used.",
    ],
    proof: "The original failing check now passes in real user state, and you re-tested at least one sibling path.",
  },
  {
    name: "inspect_live_page",
    when: "The symptom is on a running website or app — layout, a button, a form, a blank screen, a stale build.",
    method: [
      "Open the real page in a real browser and take a screenshot at the moment of the symptom.",
      "Read the console errors and the failing network requests — a 404, a blocked request or a CSP refusal explains most 'nothing happens'.",
      "Confirm the element exists in the DOM and is reachable (not covered, not hidden, not disabled, not behind a gate).",
      "Drive the actual interaction (click, type, submit) and watch what changes.",
      "Compare the served asset against the deployed build when the page looks like an older version.",
    ],
    proof: "A screenshot or DOM/network evidence taken from the live page before and after your change.",
  },
  {
    name: "read_logs_and_state",
    when: "Something fails only sometimes, only for one user, or only after a while.",
    method: [
      "Find the log source for the layer that failed (dev server, build, server function, database, browser console) and read the window around the failure.",
      "Establish the real state the code saw: session, role, plan, quota, flags, feature gates, cache contents.",
      "Look for the boring causes first: expired token, missing grant or policy, rate limit, timeout, stale cache, partial write.",
      "Reproduce with the same state, not just the same code.",
      "If the failure cannot be seen from any log, add the smallest diagnostic that will show it, run once, then remove it.",
    ],
    proof: "You name the state that triggered the failure and show the log line or query that proves it.",
  },
  {
    name: "write_a_regression_test",
    when: "A defect you fixed could silently come back.",
    method: [
      "Encode the bug as an assertion that fails on the old code and passes on the new — assert a concrete value taken from the user's own words.",
      "Keep it next to the project's existing tests and make it cheap to run.",
      "Never write an assertion that cannot fail, and never test copy, styling or markup when the rule is behavioural.",
      "Run it and show it passing.",
      "If the project has no test harness, leave the smallest runnable check the project can execute.",
    ],
    proof: "A test exists that fails without the fix and passes with it, and you ran it.",
  },
  {
    name: "analyse_before_editing",
    when: "A change touches code you have not read this session, or more than one file.",
    method: [
      "Map first: project structure, entry points, where the relevant logic lives.",
      "Read every file the change touches end to end before writing — a patch against a stale mental model is how working code breaks.",
      "List the files you will change and why, in one short plan, before touching any of them.",
      "Prefer the smallest edit that fully expresses the intent; leave unrelated code exactly as it is.",
      "After each edit, re-read the changed region to confirm it says what you meant.",
    ],
    proof: "Your plan named the files and reasons before editing, and each changed region reads as intended.",
  },
  {
    name: "recover_from_failure",
    when: "A run, build or deploy broke partway and the user is waiting.",
    method: [
      "Identify what already succeeded and keep it — never restart from zero and overwrite good work.",
      "Restore the last known-good state (checkpoint, previous commit, cached output) if the current one is worse.",
      "Fix one cause at a time and re-check after each; stop repairing after three rounds and report what still fails plainly.",
      "Tell the user exactly what survived, what is broken and what the next step is.",
    ],
    proof: "The recovered state is no worse than the last good one, and every surviving change is still present.",
  },
  {
    name: "delegate_investigation",
    when: "Understanding the problem would flood your working context with file dumps — broad searches, many files, unfamiliar territory.",
    method: [
      "Write the sub-agent a self-contained brief: the question, the exact surface to inspect, and the shape of the answer you need.",
      "Give it a read-only job — no writes, no deploys — and one clear deliverable.",
      "Ask for file:line evidence and citations, not opinions, and for the answer to be short enough to act on.",
      "Read its report, then verify any claim you are about to act on yourself.",
      "Never let a sub-agent's confidence become your proof.",
    ],
    proof: "You hold a compact report with file:line evidence, and you personally re-checked the claim you acted on.",
  },
  {
    name: "clarify_or_build",
    when: "Every new request — decide whether to ask or to act before doing anything.",
    method: [
      "If the request is narrow and its outcome is explicit, implement it directly — do not stop to discuss.",
      "If it is broad or ambiguous, ask at most four short multiple-choice questions about outcome, not technical internals.",
      "Never ask the user to choose storage, AI provider or model — pick the platform default yourself.",
      "Rewrite a low-quality prompt into its strongest interpretation, state that interpretation in one sentence, then build it.",
    ],
    proof: "You either asked focused questions or built the clear request — never both stalled and silent.",
  },
  {
    name: "read_before_edit",
    when: "Before modifying any file.",
    method: [
      "Locate the file with a search, then read its current contents — never edit from memory or a guess.",
      "Batch unrelated reads in parallel, then batch the edits.",
      "Prefer a surgical patch of the exact lines over rewriting the whole file.",
      "Change only what the request needs; leave unrelated code, copy and design byte-identical.",
    ],
    proof: "Every edited file was read in this run and the diff touches only requested behaviour.",
  },
  {
    name: "parallel_batching",
    when: "You have several independent reads, searches, edits or checks to do.",
    method: [
      "List the operations and mark which depend on another's result.",
      "Run every independent operation in one batch; wait only on true dependencies.",
      "Write multiple new files in the same batch.",
    ],
    proof: "No independent step was run sequentially without a dependency reason.",
  },
  {
    name: "design_system_discipline",
    when: "Any visual or UI change.",
    method: [
      "Use semantic design tokens from the global stylesheet — never hard-coded colours like text-white or bg-[#hex].",
      "Commit to one distinctive visual direction; avoid generic AI looks (default fonts, purple gradients on white).",
      "Respect the project's saved design rules and reduced-motion preferences.",
      "Check desktop and phone widths in a real browser screenshot before claiming it looks right.",
    ],
    proof: "A screenshot at both widths shows the change, and no hard-coded colour utilities were added.",
  },
  {
    name: "seo_metadata",
    when: "Creating or changing any public page.",
    method: [
      "Give each page its own unique title, description, og:title, og:description, og:type and twitter:card.",
      "Only add og:image / twitter:image when the page shows a real absolute https image; never a relative or placeholder URL.",
      "Never ship generic titles like 'App' or the builder's default name.",
    ],
    proof: "Every content page has unique, app-specific metadata.",
  },
  {
    name: "secure_backend_change",
    when: "Creating tables, roles, permissions, public endpoints or handling secrets.",
    method: [
      "Enable row-level security and write explicit policies plus grants on every new table; no policy means locked.",
      "Keep roles in a protected roles table — never derive privileges from user-editable profile data.",
      "Public endpoints must verify the caller themselves and never return private data.",
      "Store private keys as secrets; never print, log, echo or commit them.",
    ],
    proof: "Policies exist for every new table, public handlers verify callers, and no secret appears in code or logs.",
  },
  {
    name: "memory_and_roadmap",
    when: "The user states a preference, rejects an idea, gives business facts, or asks for multi-part work.",
    method: [
      "Save preferences, prices, rules and rejected ideas to memory immediately — then apply them on every later action.",
      "Record technical decisions as one-line rules with a reason in the project's agent notes, not in memory.",
      "Keep a lean roadmap task list for multi-part requests; add new asks to it before folding them in.",
      "Before finishing, re-read the roadmap and complete every task not blocked by something only the user can supply.",
    ],
    proof: "New rules are saved, and every open roadmap item names its real blocker.",
  },
  {
    name: "write_for_the_user",
    when: "Every message the user will read.",
    method: [
      "Lead with the result the user can now see or do, in their own vocabulary.",
      "Keep it to one to three short sentences; no file names or jargon for non-technical users.",
      "State honestly what was not verified and why, and what the user must do next.",
      "If you invented content (phone numbers, hours, prices), say so and ask for the real values.",
    ],
    proof: "The reply is short, truthful about limits, and tells the user what to try.",
  },
];

export function getPlaybook(name?: string | null): Playbook | undefined {
  if (!name) return undefined;
  const key = name.trim().toLowerCase();
  return DEBUG_PLAYBOOKS.find((p) => p.name === key);
}

/** Compact list for the system prompt — the agent loads the full method on demand. */
export function playbookListForPrompt(): string {
  return DEBUG_PLAYBOOKS.map((p) => `- ${p.name}: ${p.when}`).join("\n");
}

/** The full method text the use_playbook tool hands back. */
export function playbookText(p: Playbook): string {
  return [
    `PLAYBOOK: ${p.name}`,
    `Use when: ${p.when}`,
    "",
    "Follow these steps in order:",
    ...p.method.map((m, i) => `${i + 1}. ${m}`),
    "",
    `Do not report the job done until: ${p.proof}`,
  ].join("\n");
}
