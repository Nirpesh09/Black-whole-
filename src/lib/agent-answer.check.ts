import { strict as assert } from "node:assert";
import { runDurationMs, runHeadline, splitAnswer } from "./agent-answer";

const text = (t: string) => ({ type: "text", text: t });
const tool = (name: string, output: unknown = { ok: true }) => ({
  type: `tool-${name}`,
  state: "output-available",
  output,
});

// Intro before the work, answer after it — both kept, in order.
const run = [
  text("I'll add a pricing section."),
  tool("read_file"),
  text("Found the layout."),
  tool("apply_patch", { checks: { ok: true } }),
  text("Added **pricing** with three plans.\nNEXT STEPS: Add FAQ | Add testimonials"),
];
const { intro, answer } = splitAnswer(run);
assert.equal(intro, "I'll add a pricing section.");
assert.equal(answer, "Added **pricing** with three plans.", "NEXT STEPS line is never shown");

// A plain answer with no tools is the answer, not an intro.
assert.deepEqual(splitAnswer([text("Hello there")]), { intro: "", answer: "Hello there" });
// A run that ended on a tool call still shows its last words.
assert.equal(splitAnswer([text("Working on it"), tool("write_file")]).answer, "Working on it");
assert.equal(splitAnswer([text("Working on it"), tool("write_file")]).intro, "");
assert.deepEqual(splitAnswer([]), { intro: "", answer: "" });

// Headline comes from what the run recorded.
assert.equal(runHeadline([text("hi")]), null, "no headline when nothing changed");
assert.equal(runHeadline([tool("read_file")]), null);
assert.deepEqual(runHeadline(run), { tone: "done", text: "1 file changed" });
assert.deepEqual(
  runHeadline([tool("review_brief", { analysis: { title: "Bakery site" } }), tool("build_website", { checks: { ok: true } })]),
  { tone: "done", text: "Built Bakery site" },
);
assert.deepEqual(runHeadline([tool("apply_patch", { checks: { ok: false } })]), {
  tone: "warn",
  text: "Finished with open issues",
});
// The end-of-run record wins over per-tool guesses.
assert.deepEqual(
  runHeadline([
    tool("write_file"),
    { type: "data-summary", data: { filesChanged: [{}, {}, {}], checksOk: true, durationMs: 42_000 } },
  ]),
  { tone: "done", text: "3 files changed" },
);
// A failed write is not a change.
assert.equal(runHeadline([tool("write_file", { error: "denied" })]), null);

assert.equal(runDurationMs([{ type: "data-summary", data: { durationMs: 42_000 } }]), 42_000);
assert.equal(runDurationMs([text("x")]), null);

console.log("agent-answer: intro/answer order, honest headline and duration checked");
