- [x] Hide homepage and in-app ads for Pro/Premium; preserve compact strips for free users
- [x] Add scroll-driven black-hole finale before the dashboard ad

- [x] Replace homepage opening with the interactive Singularity Horizon hero

- [x] Rebuild dashboard as a single-composer singularity studio
- [x] Move recent projects to a profile-accessible Projects page
- [x] Apply the supplied Black Hole logo across shared brand surfaces
- [x] Convert homepage to black, add model-cost comparison, remove homepage pricing
- [x] Verify desktop and mobile flows

## Build agent reliability (2026-09-25)
- [x] Project map, code search, find references
- [x] Targeted patch edits + tracked task list
- [x] Automatic check-and-repair loop (max 3 rounds)
- [x] Per-file diffs in a Changes tab; Tasks tab
- [x] Model "Bad Request" falls back to Lovable Cloud; restore via History
- [ ] Resume an interrupted run from its last finished step
- [ ] Live collaboration on runs + comments on files/changes

## Website presentation (2026-10-04)
- [x] Apply approved Instrument Serif / Work Sans website typography
- [ ] Remove the homepage session loading screen

## Editorial presentation (2026-10-18)
- [x] Replace homepage decoration and cards with Paper & Ink full-width sections
- [x] Apply subtle background motion and glossy rounded website buttons
- [x] Verify homepage prompt, navigation, and phone/desktop layouts

## Open
- [x] Redesign normal agent working animation in gray and black; verify narrow and desktop displays (isolated real components; live model execution not exercised)
- [x] Set up email infrastructure for notify.blackwhole.online (user request 10:42 UTC)

## Welcome emails (2026-10-11)
- [x] Send a one-time welcome after a new user's successful sign-in, including Google
- [x] Add professional branded email layouts, logo animation, and support footer
- [x] Verify rendered emails and sending configuration

## Agent background (2026-10-12)
- [x] Clarify the requested agent-background change
- [x] Add an agentic grid background that reacts only to real agent activity

## Preview recovery (2026-10-13)
- [x] Sync external commit 35e7dc6 while preserving all its changes exactly
- [x] Confirm hosted preview build for 35e7dc6 succeeded and route imports exist
- [x] Repair local CSS placeholder parsing, site-gate browser crypto leak, and numeric agent activity check

## Latest GitHub recovery (2026-10-14)
- [x] Sync GitHub main through 28e8204 without reverting features
- [x] Apply four requested database changes in order
- [ ] Verify current preview compilation and repair remaining errors

## Game studio route (2026-10-22)
- [x] Make the game studio page open instead of the game gallery
- [ ] Confirm the studio's full build view for an account that owns a game

## Agent capabilities (2026-10-22)
- [x] Teach the SuperAgent the debugging and code-analysis working methods it lacks
- [x] Give it reusable skills and the ability to run focused sub-agents
- [ ] Prove a live agent run actually loads a playbook and dispatches a sub-agent
      (blocked: needs a real model call in the workspace chat — the Cloud allowance is spent)

## Monitoring fixes (2026-11-01)
- [x] Clear remaining preview type errors without redesigning pages; automatic preview check reports build OK
- [x] Review War Room cross-host invite finding: stale; current auth stays on the serving origin
- [x] Unnest project settings so its page renders; generated tree confirms authenticated-layout parent
- [x] Restore saved Superagent message parts and seed chat history; SDK checks passed
- [ ] Verify authenticated settings and old conversation end-to-end (blocked: managed preview session targets a different backend than the pinned application client)

## Agent Lovable-level upgrade (2026-11-03)
- [x] Preview runtime errors reach the chat with a one-click "Try to fix" that sends the real error to the agent
- [x] Plan mode is enforceably read-only (explicit allowlist + execution-time guard)
- [x] Settled answers render ordered Markdown (headings, lists, code, links) and an honest result label
- [x] Per-message actions: restore earlier build, plus thumbs up/down feedback
- [x] Paste and drag-and-drop images/files in the workspace composer reach the agent
- [x] Security scan reports measured results and "not tested" instead of blanket passes
- [ ] One reasoning disclosure ("Thought for Xs") instead of duplicate thinking surfaces
- [x] Preview verification labels static checks honestly; rendered checks only after a real browser run
- [x] Resolve system-prompt contradictions (plan approval, clarification limits, first-action order)
- [ ] Verify a live signed-in agent run end-to-end (blocked: app's backend address differs from the managed backend session)

## Pre-launch security audit (2026-11-15)
- [ ] Audit server routes/functions, auth/sessions, database access rules, payments/credits, AI tools, uploads, integrations, dependencies, headers/CORS, redirects, logging, rate limits, env/secret references
- [ ] Fix every confirmed Critical/High/Medium finding with minimal root-cause changes; re-run checks after each
- [ ] Fix the open model_runs public-read finding
- [ ] Report findings, fixes, can't-verify items and live configuration steps (private AUDIT.md only if gitignored)

## Sign-in recovery (2026-11-23)
- [x] Confirm hosted email/Google settings and reproduce sign-in errors
- [x] Reuse server-verified human checks for sign-in/signup and correct cookie host scope
- [ ] Replace broken Google fallback with managed sign-in
- [ ] Verify regression checks and signed-in dashboard access (blocked: credits ran out)

## Monitoring fixes (2026-11-26)
- [x] Reuse the shared server database client for background runs
- [x] Restore streamed background steps and task states in the normal timeline
- [x] Run focused regression tests and verify preview checks; authenticated background read returned 200
- [ ] Verify an actual build in the workspace (blocked: active maintenance window prevents opening the workspace)

## Screenshot fixes (2026-11-30)
- [x] Restore agent context and wait for actual tool-stream completion; current signed-in direct stream returned a complete file report
- [ ] Verify updated background-job execution on the live site (blocked: jobs execute the last published worker; deployment not requested)
- [x] Separate credit purchases from plan comparisons; phone and desktop checked while signed in
- [x] Exclude owner-only achievements at the server; signed-in non-owner shows 2/7 with no owner badge
- [x] Read the saved active file set during publishing; persistent errors and explicit repair action verified without publishing
- [ ] Verify live publish and read-back (blocked: no deployment or real project publishing performed)

## Agent files, preview and domains (2026-12-07)
- [ ] Let both agents write and manage coordinated batches of files in appropriate programming languages
- [ ] Add refresh, restart and page navigation to the normal-agent website preview
- [ ] Add an end-to-end custom-domain workflow for published user projects (via Cloudflare for SaaS)
- [ ] Restore public creator profiles and SuperAgent page saving; resolve both Project Monitoring findings
- [ ] Repair current preview checks and verify the main workflows

## Customer payments (2026-12-21)
- [x] Read existing products and create matching payment catalog, with monthly Pro/Premium renewal
- [ ] Connect checkout choices: existing UPI and new card checkout, without duplicate subscriptions
- [ ] Keep cancelled access to month end; immediate prorated upgrades and next-renewal downgrades
- [ ] Add verified, idempotent fulfillment in the owner's Supabase (requires applying the supplied SQL there)
- [ ] Verify checkout, cancellation, plan changes, credit grants and environment separation
