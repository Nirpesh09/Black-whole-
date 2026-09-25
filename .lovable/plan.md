# Make the build agent consistently reliable

The agent already has real tools (read/list files, checks, commands, research, build_website with asset/link verification). What's missing is a disciplined loop around them. This plan adds six upgrades, built in order so each one strengthens the next.

## 1. Deeper project understanding
- Before any edit on an existing project, the agent builds a **project map**: file tree, each file's purpose, exports/imports, routes, and which files depend on which.
- Map is cached per project version and refreshed only for changed files, so it stays fast.
- New `search_code` tool (text search across project files) and `find_references` so the agent sees every place a change touches before making it.

## 2. Dependable multi-step execution
- The plan becomes a real, tracked task list: each step is `pending → running → done / failed`, stored with the run.
- The agent must finish or explicitly skip every step; it cannot end the run with open steps.
- Edits become **targeted patches** (change these lines in this file) instead of rewriting whole files, so unrelated code is never lost.

## 3. Automatic test-and-fix loop
- After every build: run checks (syntax/type checks, broken imports, asset and link verification, preview loads without errors).
- On failure the agent reads the exact error, fixes it, and re-checks — up to 3 rounds, then stops and reports honestly what still fails.
- Each round appears in the live activity card (Errors tab) so the user sees real attempts, not a spinner.

## 4. Change previews and diffs
- Every run produces a per-file diff (added / changed / removed lines) against the previous version.
- New "Changes" tab in the activity card with side-by-side or inline view, collapsible per file.
- Final summary lists exactly which files changed and why.

## 5. Recovery after failures
- Automatic checkpoint before each run; one-click "Restore previous version" if a run breaks things.
- Runs survive interruptions: progress is saved per step, so a dropped connection or model error resumes from the last finished step instead of starting over.
- Model errors (quota, bad request, timeouts) switch to Lovable Cloud once, then fail clearly with a readable message.

## 6. Collaboration on complex builds
- Collaborators see the live run, task list, and diffs of a shared project in real time.
- Comments can be attached to a file or a change; the agent reads open comments as extra instructions on the next run.
- Run history shows who asked for what and what changed.

## Order and scope
Build 1 → 3 → 4 → 5 → 2 → 6 in stages, verifying each with a real run before moving on. Superagent gets the same recovery and error handling in stage 5.

## Technical details
- Project map + search: new server module computing a dependency graph from stored project files; cached in a `project_index` table keyed by project version (with GRANTs + RLS by owner/collaborator).
- Tasks: `agent_run_steps` table (run_id, idx, title, status, error, started/finished). Prompt rule plus server check refusing final summary while steps are open.
- Patch tool: `apply_patch` with find/replace blocks, rejected if the anchor text doesn't match exactly.
- Fix loop: wraps `run_checks` + `verifyAssetsAndLinks` + preview console capture; max 3 repair iterations, enforced server-side.
- Diffs: computed server-side with the `diff` package from the previous version in `checkpoints`; streamed as a data part to the activity card.
- Resume: run state persisted after each step; client reconnect passes run id.
- Realtime for collaborators via backend realtime channels on run steps and comments.
