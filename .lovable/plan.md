# Peak Agent: learns from the user, asks when unsure, feels alive

## Goal
Make the normal agent behave like a senior engineer who understands the user, learns from them over time, asks only when truly unsure, and shows its work with a calm, high-class live animation.

## What the user will see

1. **Understanding card first.** Before it works, the agent shows a short card: "What you asked / what I think you want / what I'll build / what I'm unsure about". If something is unclear, it asks in that card and you answer in a text box.
2. **Live thinking.** A glowing, breathing brain line shows what it's doing right now ("Reading your homepage", "Fixing the sign-in button"). Pull it down to read the real thinking.
3. **Step lines.** Each step glows while running, then settles with a one-line result. Commands and changed files can be expanded.
4. **Final summary.** A short wrap-up: what changed, what was checked, what wasn't checked, what to try next.
5. **"What I learned about you" panel.** In agent settings you can see, edit or delete everything the agent remembers about you (your style, preferences, rules, words to avoid). Nothing is hidden.
6. **Teach it directly.** Say "remember this" or "always do X" and it saves it as a rule. Say "forget that" and it deletes it.
7. **Self-improving.** After each task it reviews itself: what went wrong, what worked. It saves new lessons (with your approval toggle on), and uses them next time.
8. **Animation polish.** One unified look across thinking, working and done states: soft breathing glow, smooth transitions, no flicker, respects "reduce motion" settings, and stays within the gray/black working style you chose.

## Build steps

1. **User model (learning):** new per-user store for preferences, rules and lessons with source (taught by you / learned by agent) and confidence. Loaded into every run.
2. **Teach / forget actions:** agent tools `learn_preference`, `forget_preference`, `list_learned`; auto-detect "remember / always / never / forget" phrases.
3. **Reflection step:** at the end of each run the agent writes 0–3 lessons; low-confidence ones are queued for your approval in the panel.
4. **Clarify-when-unsure rule:** the agent scores its confidence; below threshold it must ask (max 3 short questions, with options + free text) instead of guessing.
5. **Understanding card + final summary** components wired to the real stream (no fake progress).
6. **Animation pass:** a single motion system for brain glow, step lines and completion; reduced-motion fallback.
7. **Settings panel:** "What I learned about you" list with edit/delete/approve.
8. **Tests:** small checks for the rules — "forget" really deletes, unapproved lessons are not used, confidence threshold forces a question.
9. **Real check:** run one task end to end in the browser once AI credits are available.

## Honest limits
- The agent's raw intelligence comes from the AI model it uses; this plan improves how it thinks, remembers, asks and shows work, not the model itself.
- "Upgrades itself" means it learns rules and lessons, not rewriting its own code without you.
- Live testing needs AI credits; if they're out, I'll verify the screens and tests only and tell you what's unchecked.

## Technical details
- New table `agent_user_profile` (user_id, kind: preference|rule|lesson, text, source, confidence, approved, timestamps) with RLS owner-only + grants; migration only.
- Tools added in `src/routes/api/build-chat.ts`; injected memory block built server-side from approved rows (capped size).
- Reflection runs as a cheap final model call after `run_checks`.
- UI: extend `LiveRun.tsx`, `ThinkingIndicator.tsx`, `WorkingMark.tsx`; new `UnderstandingCard.tsx`, `LearnedPanel.tsx`; motion tokens in `src/styles.css`.
- Tests next to `agent-debug-playbooks.check.ts`.
