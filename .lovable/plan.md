# Normal agent upgrade: live thinking, step summaries, questions, plans, publishing

## What already exists (and stays)
- The gray and black working look, the 2×2 working mark, and the streamed "thinking" text.
- The live step list while the agent runs, and one summary when it finishes.
- A plan card with Approve and Edit, but only in Plan mode.
- A question card. In Build mode it is mostly switched off, because the agent is told never to ask.
- Publishing a site from the Publish button. Unpublishing does not exist yet, and the agent cannot publish by itself.

## What the user will see

```text
[brain] Thinking...  (glowing, breathing)     v  <- tap to see what it is thinking
"I'll add a contact form and wire it to email."   <- short opening summary
  * Reading the homepage          (glowing while running)
    -> Found the footer and form area             <- one-line result when done
  * Writing contact form          (glowing)
    -> Added form + validation
  * Checking the build
    -> Build passed
-----------------------------------------------
Big summary: what changed, which files, what was checked, what to try next
[Activity]  <- opens the full real-time log: every step, command, file, diff
```

1. **Thinking row:** a brain icon with a glowing, breathing pulse that lasts as long as the agent is really thinking. Pulling it down shows the agent's actual thinking text as it streams in. Nothing in it is made up.
2. **Opening summary:** one short line on what it understood and what it will do. It comes from the agent's own first message.
3. **Step lines:** each real action shows as one line that glows while it runs. When the step finishes, the line settles and shows a one-line result (for example "Found 3 files" or "Build passed"). A failed step shows red and says why.
4. **Pull-up:** when the run ends, the step lines fold into one row you can tap to open again. Below it sits a big final summary: what changed, the files, the checks and their results, and what to try next.
5. **Activity:** a button that opens the full live log beside the chat: every step, command and its output, files read and written, diffs, and timings. It updates in real time while the agent works.
6. **Questions when unsure:** if the request is unclear or risky, the agent stops and shows a question card. The card offers 2 to 4 choices plus a box where you type your own answer. Your answer goes back to the agent, and it carries on from the same point. The agent may ask at most once per run, so it does not keep pestering.
7. **Plan mode like Lovable:** the agent looks through the project without changing anything. Then it writes a full plan: what you'll get, the pages and files, the steps, and a technical section. You get Approve, Edit, and Reject. Approve switches to Build and carries out the plan. Edit sends your changes and gets back an updated plan.
8. **Publishing by chat:** you can say "publish my app", "update the live site" or "unpublish it". The agent asks you to confirm with a small card first, does it, then shows the live link and its status. Unpublishing takes the site offline and keeps your work.

## Technical section
- `src/routes/api/build-chat.ts`
  - Stream a `data-step` part (id, label, status running/done/error, result line) around every tool call. The UI draws only from these, so nothing is faked.
  - Have the agent write a short opening line first and a structured final summary (changes, files, checks, next steps).
  - Turn `ask_clarification` back on in Build mode, limited to one per run. It stops the run, and the answer resumes it.
  - Plan mode: `propose_plan` gets `summary`, `technical`, and `risks` fields. Write tools stay blocked until the plan is approved.
  - New tools `publish_site`, `unpublish_site`, and `site_status`. They return `awaiting_confirmation` first, and only act after the user confirms.
- `src/lib/projects.functions.ts`: add `unpublishProject`, which sets `published=false` and `status="draft"` and keeps `published_html` for later. Check that the caller owns the project.
- UI (`src/components/agent/run/*`, `workspace/BuildChat.tsx`, `ThinkingStream.tsx`, `RunSummaryCard.tsx`, Activity panel): a new `BrainThinking` row, glowing step lines with their results, the fold-up row, the large summary, a question card with a free-text box, plan Approve/Edit/Reject, and a publish confirm card. All colors use the agent's existing gray/black tokens, and animation is turned off for people who prefer reduced motion.
- Tests: check the step-status transitions, the one-question-per-run limit, that no writes happen in Plan mode before approval, and that unpublishing checks ownership.
- Verify: drive a real signed-in run in the preview, covering the question, the plan approval, publish, and unpublish, and take screenshots.

## Limits to know
- Publishing here means your users' sites at blackwhole.online/p/your-site. The agent cannot publish the Black Hole platform itself.
- Live runs need AI credits. Your Cloud allowance was spent earlier, so the full live test may have to wait until it refreshes.
