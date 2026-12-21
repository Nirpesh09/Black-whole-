import { useState } from "react";

const inputStyle =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600";
const buttonStyle =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600";

function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const COPY_FIELDS = [
  {
    key: "audience",
    label: "Who is it for?",
    placeholder: "e.g. first-time sourdough bakers",
  },
  {
    key: "offer",
    label: "What do you offer?",
    placeholder: "e.g. a Saturday baking class",
  },
  {
    key: "outcome",
    label: "What specific outcome can you deliver?",
    placeholder: "e.g. two loaves to take home",
  },
  {
    key: "mechanics",
    label: "How does it work?",
    placeholder: "e.g. four hours, ingredients and tools included",
  },
  {
    key: "proof",
    label: "Proof you can verify (optional)",
    placeholder: "e.g. a photo of your own work and its date",
  },
  {
    key: "action",
    label: "What should the visitor do next?",
    placeholder: "e.g. See available dates",
  },
] as const;

type CopyKey = (typeof COPY_FIELDS)[number]["key"];
type CopyDraft = Record<CopyKey, string>;
const EMPTY_COPY: CopyDraft = {
  audience: "",
  offer: "",
  outcome: "",
  mechanics: "",
  proof: "",
  action: "",
};
const HYPOTHETICAL_COPY: CopyDraft = {
  audience: "first-time sourdough bakers",
  offer: "Saturday baking class",
  outcome: "Bake two loaves to take home",
  mechanics: "A four-hour workshop with ingredients and tools included",
  proof: "",
  action: "See available dates",
};
const COPY_REQUIRED = COPY_FIELDS.filter((field) => field.key !== "proof");

function LandingCopyWorksheet() {
  const [draft, setDraft] = useState<CopyDraft>(EMPTY_COPY);
  const [example, setExample] = useState(false);
  const [proofChecked, setProofChecked] = useState(false);
  const [criteria, setCriteria] = useState([false, false, false]);
  const clean = (key: CopyKey) => draft[key].trim();
  const ready = COPY_REQUIRED.every((field) => clean(field.key));
  const missing = COPY_REQUIRED.filter((field) => !clean(field.key)).length;
  const proof = proofChecked ? clean("proof") : "";
  const headline =
    clean("outcome") && clean("audience") ? clean("outcome") + " — for " + clean("audience") : "";
  const subhead = [clean("offer"), clean("mechanics")].filter(Boolean).join(". ");
  const output = [
    example
      ? "HYPOTHETICAL EXAMPLE — adapt and verify before publishing."
      : "WORKING DRAFT — verify every claim before publishing.",
    "HEADLINE\n" + (headline || "[Outcome and audience needed]"),
    "SUBHEAD\n" + (subhead || "[Offer and mechanics needed]"),
    "PROOF\n" + (proof || "[Omit this section until you have verifiable evidence.]"),
    "CALL TO ACTION\n" + (clean("action") || "[Action needed]"),
    "FIVE-SECOND TEST\n" +
      criteria.filter(Boolean).length +
      "/3 checks marked passed. Based on your own observations, not an automated conversion score.",
  ].join("\n\n");
  const update = (key: CopyKey, value: string) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setCriteria([false, false, false]);
    if (key === "proof") setProofChecked(false);
  };
  const reset = () => {
    setDraft(EMPTY_COPY);
    setExample(false);
    setProofChecked(false);
    setCriteria([false, false, false]);
  };
  return (
    <section
      aria-labelledby="copy-worksheet-heading"
      className="space-y-5 rounded-2xl border border-slate-300 bg-slate-50 p-4 text-slate-900 sm:p-6"
    >
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          Free interactive worksheet
        </p>
        <h2 id="copy-worksheet-heading" className="text-xl font-bold">
          Build your landing-page copy draft
        </h2>
        <p className="text-sm leading-6">
          Use facts you know about your business. This worksheet assembles your draft locally,
          without an AI request or sending your entries to a server. Your draft stays in this tab.
        </p>
      </header>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={buttonStyle}
          onClick={() => {
            setDraft(HYPOTHETICAL_COPY);
            setExample(true);
            setProofChecked(false);
            setCriteria([false, false, false]);
          }}
        >
          Load hypothetical example
        </button>
        <button type="button" className={buttonStyle} onClick={reset}>
          Clear worksheet
        </button>
      </div>
      {example && (
        <p className="text-sm font-semibold" role="status">
          Hypothetical example, not a real business or verified offer. Replace the facts before
          publishing.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {COPY_FIELDS.map((field) => (
          <label key={field.key} className="block space-y-1 text-sm font-semibold">
            <span>{field.label}</span>
            <input
              className={inputStyle}
              type="text"
              maxLength={400}
              value={draft[field.key]}
              placeholder={field.placeholder}
              onChange={(event) => update(field.key, event.target.value)}
            />
          </label>
        ))}
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={proofChecked}
          disabled={!clean("proof")}
          onChange={(event) => {
            setProofChecked(event.target.checked);
            setCriteria([false, false, false]);
          }}
        />
        <span>
          I verified my proof and have any permission needed to publish it. Unchecked proof is
          intentionally omitted.
        </span>
      </label>
      <div className="rounded-xl border border-slate-300 bg-white p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Hero preview</p>
        <h3 className="mt-2 break-words text-2xl font-bold">
          {headline || "Your specific outcome — for your audience"}
        </h3>
        <p className="mt-2 break-words text-sm">
          {subhead || "Explain what visitors get and how it works."}
        </p>
        {proof && <p className="mt-3 break-words text-sm font-medium">{proof}</p>}
        <p className="mt-4 inline-block max-w-full break-words rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
          {clean("action") || "Your specific action"}
        </p>
        <p className="mt-2 text-xs text-slate-600">
          Visual preview only; this is not a live button.
        </p>
      </div>
      <fieldset className="space-y-2 rounded-lg border border-slate-300 p-3">
        <legend className="px-1 text-sm font-semibold">Five-second test</legend>
        <p className="text-sm">
          Show the preview to a person unfamiliar with your business for five seconds, then hide it.
          Mark what they could answer without hints.
        </p>
        {["What is offered?", "Who is it for?", "What should I do next?"].map((question, index) => (
          <label key={question} className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={criteria[index]}
              disabled={!ready}
              onChange={(event) =>
                setCriteria((current) =>
                  current.map((value, i) => (i === index ? event.target.checked : value)),
                )
              }
            />
            {question}
          </label>
        ))}
        <p aria-live="polite" className="text-sm font-semibold">
          {criteria.filter(Boolean).length}/3 observed answers. This is not a conversion prediction.
        </p>
      </fieldset>
      <label className="block space-y-1 text-sm font-semibold">
        Draft and notes (plain text)
        <textarea className={inputStyle + " min-h-56 font-mono"} readOnly value={output} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={buttonStyle + " disabled:opacity-50"}
          disabled={!ready}
          onClick={() => downloadText("landing-page-copy-draft.txt", output)}
        >
          Download draft
        </button>
        <p aria-live="polite" className="text-sm">
          {ready
            ? "Draft ready to review; no performance claims are implied."
            : missing + " required fields still empty."}
        </p>
      </div>
    </section>
  );
}

const RELEASE_CHECKS = [
  {
    id: "snapshot",
    name: "Backup and rollback",
    instruction: "Save the current version and know the exact action to restore it.",
  },
  {
    id: "scope",
    name: "Preserve existing behavior",
    instruction: "Compare the changed and unchanged areas against your written scope.",
  },
  {
    id: "interaction",
    name: "Critical interaction",
    instruction:
      "Record a before-and-after observation for a real click, form or other critical action.",
  },
  {
    id: "mobile",
    name: "Mobile and desktop",
    instruction: "Check navigation and changed content on both screen sizes.",
  },
  {
    id: "checks",
    name: "Build or platform checks",
    instruction:
      "Run available checks; inspect issues in the preview instead of relying on a screenshot.",
  },
  {
    id: "truth",
    name: "Content and links",
    instruction: "Confirm prices, claims, contact details and links on the changed pages.",
  },
  {
    id: "privacy",
    name: "Data and permissions",
    instruction:
      "Confirm no private data or secrets are exposed; use safe test data and no real payments.",
  },
  {
    id: "release",
    name: "Publication plan",
    instruction:
      "Write down how you will validate the published version and roll back if it fails.",
  },
] as const;
type ReleaseStatus = "pending" | "pass" | "fail";
type ReleaseRow = { status: ReleaseStatus; evidence: string };
const emptyChecks = (): Record<string, ReleaseRow> =>
  Object.fromEntries(RELEASE_CHECKS.map(({ id }) => [id, { status: "pending", evidence: "" }]));

function MaintenanceWorksheet() {
  const [scope, setScope] = useState("");
  const [preserve, setPreserve] = useState("");
  const [rollback, setRollback] = useState("");
  const [checks, setChecks] = useState(emptyChecks);
  const passed = RELEASE_CHECKS.filter(
    ({ id }) => checks[id].status === "pass" && checks[id].evidence.trim(),
  ).length;
  const failed = RELEASE_CHECKS.filter(({ id }) => checks[id].status === "fail").length;
  const ready =
    passed === RELEASE_CHECKS.length && [scope, preserve, rollback].every((value) => value.trim());
  const verdict = failed
    ? "HOLD: one or more checks failed."
    : ready
      ? "All checks marked passed with evidence. Review before publishing."
      : "Not ready: finish checks and planning fields.";
  const record = [
    "AI WEBSITE RELEASE TEST RECORD",
    "Change: " + (scope.trim() || "[not recorded]"),
    "Must remain unchanged: " + (preserve.trim() || "[not recorded]"),
    "Rollback: " + (rollback.trim() || "[not recorded]"),
    verdict,
    ...RELEASE_CHECKS.map(
      ({ id, name }) =>
        name + ": " + checks[id].status + "\nEvidence: " + (checks[id].evidence.trim() || "[none]"),
    ),
    "Self-reported test record. Not an automated security audit or publication guarantee.",
  ].join("\n\n");
  const editCheck = (id: string, patch: Partial<ReleaseRow>) =>
    setChecks((previous) => ({
      ...previous,
      [id]: { ...previous[id], ...patch },
    }));
  const editPlan = (setter: (value: string) => void, value: string) => {
    setter(value);
    // New scope invalidates prior test evidence.
    setChecks(emptyChecks());
  };
  return (
    <section
      aria-labelledby="release-worksheet-heading"
      className="space-y-5 rounded-2xl border border-slate-300 bg-slate-50 p-4 text-slate-900 sm:p-6"
    >
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          Free interactive worksheet
        </p>
        <h2 id="release-worksheet-heading" className="text-xl font-bold">
          Website release checklist
        </h2>
        <p className="text-sm leading-6">
          Plan one change, test it, and save a record before publishing. All entries stay in this
          tab. This checklist does not inspect your website or publish it.
        </p>
      </header>
      <div className="space-y-3">
        <label className="block space-y-1 text-sm font-semibold">
          What is changing?
          <input
            type="text"
            maxLength={500}
            className={inputStyle}
            value={scope}
            placeholder="e.g. Fix the counter button"
            onChange={(event) => editPlan(setScope, event.target.value)}
          />
        </label>
        <label className="block space-y-1 text-sm font-semibold">
          What must remain unchanged?
          <input
            type="text"
            maxLength={500}
            className={inputStyle}
            value={preserve}
            placeholder="e.g. Existing routes and sign-in"
            onChange={(event) => editPlan(setPreserve, event.target.value)}
          />
        </label>
        <label className="block space-y-1 text-sm font-semibold">
          How will you roll back?
          <input
            type="text"
            maxLength={500}
            className={inputStyle}
            value={rollback}
            placeholder="e.g. Restore the previous version from history"
            onChange={(event) => editPlan(setRollback, event.target.value)}
          />
        </label>
        <p className="text-xs text-slate-600">
          Changing these planning fields resets your recorded checks to avoid stale results.
        </p>
      </div>
      <div className="space-y-3">
        {RELEASE_CHECKS.map(({ id, name, instruction }) => (
          <fieldset key={id} className="space-y-2 rounded-lg border border-slate-300 bg-white p-3">
            <legend className="px-1 text-sm font-bold">{name}</legend>
            <p className="text-xs leading-5 text-slate-600">{instruction}</p>
            <label className="block space-y-1 text-sm font-semibold">
              Result for {name.toLowerCase()}
              <select
                className={inputStyle}
                value={checks[id].status}
                onChange={(event) => editCheck(id, { status: event.target.value as ReleaseStatus })}
              >
                <option value="pending">Not tested</option>
                <option value="pass">Passed</option>
                <option value="fail">Failed</option>
              </select>
            </label>
            <label className="block space-y-1 text-sm font-semibold">
              Evidence for {name.toLowerCase()}
              <input
                type="text"
                maxLength={500}
                className={inputStyle}
                value={checks[id].evidence}
                placeholder={
                  id === "interaction"
                    ? "e.g. Counter 0 → 1 after click (observed)"
                    : "Write what you actually observed."
                }
                onChange={(event) => editCheck(id, { evidence: event.target.value })}
              />
            </label>
          </fieldset>
        ))}
      </div>
      <div className="rounded-lg border border-slate-300 bg-white p-4" aria-live="polite">
        <p className="text-sm font-semibold">
          {passed}/{RELEASE_CHECKS.length} checks passed with evidence · {failed} failed
        </p>
        <p className="mt-1 text-sm">{verdict}</p>
      </div>
      <label className="block space-y-1 text-sm font-semibold">
        Test record (plain text)
        <textarea className={inputStyle + " min-h-56 font-mono"} readOnly value={record} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={buttonStyle}
          onClick={() => downloadText("website-release-checklist.txt", record)}
        >
          Download test record
        </button>
        <button
          type="button"
          className={buttonStyle}
          onClick={() => {
            setScope("");
            setPreserve("");
            setRollback("");
            setChecks(emptyChecks());
          }}
        >
          Clear checklist
        </button>
      </div>
    </section>
  );
}

/** SSR-safe, local-only worksheets available on the two relevant article routes. */
export function ArticleWorksheet({ slug }: { slug: string }) {
  if (slug === "landing-page-copy-that-converts") return <LandingCopyWorksheet />;
  if (slug === "maintaining-your-ai-built-website") return <MaintenanceWorksheet />;
  return null;
}
