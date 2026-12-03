# Lovable security scan: triage (2 Dec 2026)

20 findings were reported. Several were already fixed in code and flagged "Outdated";
three were real and are fixed in this change. Nothing below is marked fixed unless
the code was read and the fix verified.

## Fixed in this change
| Finding | Root cause | Fix |
|---|---|---|
| Users can award themselves a role (critical) | `project_collaborators` UPDATE policy matched the unverified JWT email claim with no column limit, so a client could rewrite `role`/`status`/`user_id` directly | Policy dropped; accept/decline only through `respondToInvite` (verifies mailbox); immutability trigger on `project_id`/`user_id`. SQL: `supabase/migrations/20261202180000_*` |
| Anyone can see a site owner's plan / identify staff roles | Base `profiles` row policy exposed whole public rows, including `plan`, `staff_tier`, `is_owner`, `user_role` | Public pages moved onto the `public_profiles` view; base table limited to own row; username check via `username_taken()`. SQL: `supabase/migrations/20261202180100_*` |
| Anyone can falsify visitor activity | `trackPageView`/`trackAction`/`reportWatcherError` accepted any session id | Writes require the caller to own the session (IP hash or signed-in user) |

## Already fixed in code (scanner snapshot is stale: "Outdated")
- Privileged roles claimed with unverified email: both code paths now use `verifiedMembershipEmail()`.
- War-room member deletes others' messages: account deletion no longer deletes by display name; legacy rows are retained for review.
- Admin can reinstate own account: `setUserStatus` throws before the upsert when `userId === caller`.
- Unverified email exposes invite-linked project names: `listMyInvites` requires a verified email.
- Games: other users' draft metadata: `getGameByProjectId` checks `isOwner || isPublished`.

## Verified safe (tested, no change needed)
- *Agent room read/post by anyone (critical)*: does NOT reproduce. Live probes return 401 for GET and POST /api/war-room/messages and /api/war-room/state without an agent key or membership; agent-bridge returns 403 without its token; join requires sign-in plus a valid invite. The room tables have RLS enabled with no anon/authenticated policy or grant, so the anon key cannot read them directly. Hardened anyway: the bridge token compare is now constant-time.
- *Workspace member can trigger unwanted project edits (critical)*: the RLS helper only allows `role IN ('editor','admin')` for writes, and build-chat scopes every project to `user_id = caller`. The only path was to self-promote first, which is closed by finding 1.
- Invitee listing, games drafts, watcher session writes: fixed or verified in this pass.

## Not yet checked, needs a code read
- Workspace member can trigger unwanted project edits (critical)
- Signed-in user can make the app browse public websites / SSRF (critical)
- Vercel sign-in redirect, prompt injection, send visitors' data to any website, public profile search manipulation, preview script execution, war-room/private prompts, collaborator listing
- Maintenance access link: signing secret falls back to the service-role key and then to a static token. Should require a dedicated `MAINTENANCE_LINK_SECRET`.
- Dependencies: scan reports cross-spawn via @lovable.dev/mcp-js and @react-three/drei; repo already overrides `cross-spawn` to 7.1.0, but `npm ls` reports it invalid and `npm audit` shows 47 issues (2 critical: tinypool, vitest, both dev-only).

## Owner action required

Migrations are mirrored into `drizzle/migrations/0025_*` and `0026_*` so whichever pipeline runs, the SQL applies. Both files are idempotent and safe to run twice.
Run the two new SQL files against the live Supabase project. The code in this repo does not apply them.

## Re-check (3 Dec 2026) — Lovable's 16 findings (Critical 6 + Warning 10)

Lovable's Findings page (last run 3 Dec 2026, 1:08 PM IST) lists 16 findings,
almost all marked "Outdated finding". Each was verified against the code at
head `b15fd9a9` before changing anything. Corrections to the notes above:
there is NO `drizzle/migrations/0026_*` file in the repo (only 0025) — the
plan-freeze mirror is created in this change as `0026_profile_plan_freeze.sql`.

| # | Finding | Verdict |
|---|---|---|
| C1 | Any signed-in user can run paid Superagent commands | **Fixed in this change (code).** Root cause was C6: the gate read `profiles.plan`. It now gates on `resolveUserPlan()` (subscriptions only, fail-closed). |
| C2 | Submitted text can change DB queries / run commands (warp-master, 8 paths) | **Admin-only by design + hardened in this change.** All three entry points require owner/super_admin + a live admin-portal grant. Defense in depth added: file paths confined to the project root, npm names validated, rollback hashes must be hex SHAs. `run_shell`/`run_sql` stay admin-only. |
| C3 | Anyone can see private project prompts | **Fixed in this change (code).** `getShowcase` fetched every published project's prompt and returned it to anyone; no UI ever renders it. Prompts are no longer fetched or returned. |
| C4 | Staff privileges through a false email | **Already fixed in code.** `respondToInvite` requires `verifiedMembershipEmail()` (confirmed mailbox + verified OAuth identity); `grantAdmin` is owner-only; migration 0025 dropped the vulnerable UPDATE policy. The 0025 migration must still be applied live to close the direct-client path. |
| C5 | Server can be made to visit any website (SSRF) | **Partly fixed already; redirect hole fixed in this change.** `safeWebsiteUrl` blocks private IPs, but `fetchCloneReference` followed redirects unchecked. It now re-validates every redirect hop. |
| C6 | Self-assign paid plans on profiles | **Fixed in this change (code) + migration mirror added.** Plan gates now use `resolveUserPlan()` / subscriptions with live-status checks; `drizzle/migrations/0026_profile_plan_freeze.sql` mirrors the Supabase freeze (which must still be applied live — see below). |
| W1 | Private project snapshots readable by another user | **Already fixed in code.** `getCheckpoint` filters `user_id = caller`, and the RLS policy is user-scoped. No change. |
| W2 | Former collaborators can still read their own messages | **Fixed in this change (migration).** New `0027_messages_membership_policy` (drizzle + Supabase mirror): reads/updates/deletes additionally require current membership (owner or accepted collaborator). Must be applied live. |
| W3 | Anyone can inflate public game play counts | **Already mitigated in code.** The RPC's anon grant was revoked in repo migration `20261115000003` (needs live apply), and the `incrementGamePlays` server fn is per-IP throttled (60/min). Residual: distributed inflation at 60/min/IP. No change. |
| W4 | Checkout redirect to arbitrary subdomains | **Fixed in this change (code).** `safeReturn` no longer accepts any `*.lovable.app` host — only `blackwhole.online`, its subdomains, and this project's own preview host. The edge function must be redeployed (`supabase functions deploy create-checkout`) for this to take effect. |
| W5 | Signed-in user can read files outside their project | **Fixed in this change (code).** `readSandboxFile` used absolute paths verbatim; the build-chat tool's path comes from model input. All paths are now confined to the project root. |
| W6 | Markup injection into watcher alert emails | **Fixed in this change (code).** `reportWatcherError` is public and its message/URL went raw into HTML mail. All interpolated values are now HTML-escaped at the three alert call sites. |
| W7 | Maintenance access with a false owner email | **Fixed in this change (code).** The bearer-token path was sound (Supabase-verified email), but minting also accepted `?key=` with a static token shipped in the client bundle. That path is removed — minting now requires a signed-in owner token only. |
| W8 | Model-role history injection into Gemini prompt | **Fixed in this change (code).** Caller history is now delivered entirely as `user` turns; nothing caller-supplied can impersonate the `model` role. |
| W9 | Past-due users can create paid game projects | **Fixed in this change (code).** The gate treated any `status === "active"` as paid and never checked status for `plan === "pro"`. Now requires a paid plan AND a live status (`active`/`trialing`); the `profiles.plan` fallback applies only when no subscription row exists. |
| W10 | Signed-in user can set the model's instructions | **Fixed in this change (code).** Caller `system` messages are now dropped; the endpoint's system prompt is only the fixed platform policy. Behaviour change: clients must move instructions into user messages. |

### Still needs a live apply (code alone cannot do it)

These repo changes only take effect in production when applied to the live
Supabase project — run them in Lovable Cloud → SQL editor (or the matching
pipeline), in this order:

1. `supabase/migrations/20261115000002_profile_plan_freeze.sql` — freezes
   `profiles.plan` (C1/C6 DB layer). Idempotent; safe to re-run.
2. `drizzle/migrations/0025_lock_collaborator_self_promotion.sql` (mirror:
   `supabase/migrations/20261202180000_lock_collaborator_self_promotion.sql`)
   — drops the vulnerable collaborator UPDATE policy (C4 DB layer).
3. `supabase/migrations/20261115000003_rls_storage_fixes.sql` — revokes the
   anon grant on `increment_game_plays` (W3 DB layer).
4. `supabase/migrations/20261203130000_messages_membership_policy.sql` — the
   new messages-membership policy (W2). Idempotent.
5. Redeploy the `create-checkout` edge function (W4): the code fix in
   `supabase/functions/create-checkout/index.ts` only takes effect after
   `supabase functions deploy create-checkout`.

Whether 1–3 were already applied live could NOT be verified from here —
Lovable's `query_database` needs a `projects:write` scope the current
connection does not have. If they were applied, the scanner should clear
those findings on its next scan after this change is published; if not,
apply them with the steps above.

## Re-check (3 Dec 2026, ~15:45 IST) — fresh scan still lists all 16

Lovable ran a FRESH scan (last run 3:00:49 PM IST) after the 06a27907
publish and still lists all 16 findings (Critical 6, Warning 10),
unchanged in titles/counts. 15 of 16 are marked "Outdated finding"; the
Critical warp-master finding has no Outdated badge in the list view
(its detail dialog still says Status "Outdated"). Every finding was
re-verified against the code at head `378de922` before changing
anything. Lyra's `d0c0f26b` (public studio) and the strip-logos push
(`378de922`) did not touch the fixed code. Newly found in this round:

| # | Finding | Verdict |
|---|---|---|
| C1 | Any signed-in user can run paid Superagent commands | **Still fixed in code (no change).** `runSuperagentCommand` gates on `resolveUserPlan()` (subscriptions only, fail-closed) + admin role. |
| C2 | Submitted text can change DB queries / run commands (warp-master, 8 paths) | **Hardened further in this change.** The 3 Dec gate is real (all 4 exported fns call `assertOwner` → `requireStaff(super_admin)` + live admin-portal grant; the only caller is the authenticated route). But three reachable holes remained: (1) `list_files` ran `find ${dir}` in a shell — a dir starting with `-` (`-exec id {} +`, `-delete`) was parsed as a find expression; listing is now pure Node, no shell. (2) `git commit -m ${JSON.stringify(msg)}` ran through a shell, where `$(...)`/backticks still execute inside double quotes — all git/npm calls now go through `execFile` with argv (`runFile`), no shell. (3) `write_file`/`delete_file` could overwrite the auth gate itself — `src/lib/staff.server.ts` and `src/lib/admin-session.server.ts` are now in `AUTH_PROTECTED_FILES`. (4) Paths were confined only lexically — `assertPathInsideRoot` now also checks the realpath, so symlinks cannot escape the root. `run_shell`/`run_sql` remain admin-only by design: the scanner will likely keep flagging those two patterns because it cannot prove the runtime gate. |
| C3 | Anyone can see private project prompts | **Still fixed in code (no change).** `getShowcase` no longer fetches or returns prompts. |
| C4 | Staff privileges through a false email | **Still fixed in code (no change).** `respondToInvite` requires `verifiedMembershipEmail()` and only ever sets status/user_id/accepted_at (never role); `grantAdmin` is owner-only. The 0025 migration must still be applied live to close the direct-client path. |
| C5 | Server can be made to visit any website (SSRF) | **Still fixed in code (no change).** Every redirect hop is re-validated through `safeWebsiteUrl`. |
| C6 | Self-assign paid plans on profiles | **Still fixed in code (no change).** No plan gate reads `profiles.plan` anymore except the removed games fallback (see W9). DB freeze still needs live apply (step 1 above). |
| W1 | Private project snapshots readable by another user | **Already fixed in code (no change).** `getCheckpoint` filters `user_id = caller`, and the 0001 RLS policy is user-scoped (`auth.uid() = user_id`). |
| W2 | Former collaborators can still read their own messages | **Needs live apply only (no code change).** Migration 0027 exists (drizzle + identical Supabase mirror); it has not been applied live. Step 4 above. |
| W3 | Anyone can inflate public game play counts | **Still mitigated in code (no change).** `incrementGamePlays` is per-IP throttled (60/min); the anon RPC grant revoke lives in `20261115000003` (step 3 above). Residual: distributed inflation at 60/min/IP. |
| W4 | Checkout redirect to arbitrary subdomains | **Still fixed in code (no change).** `safeReturn` allow-lists only `blackwhole.online`, its subdomains, and the project's own preview host. Still needs the edge-function redeploy (step 5 above). |
| W5 | Signed-in user can read files outside their project | **Hardened further in this change.** `resolveSandboxPath` confinement confirmed. The `head`/`ls` fallback commands used `${JSON.stringify(abs)}` — double quotes still allow `$(...)`/backtick substitution, so a crafted path could run commands inside the sandbox; both now use POSIX single-quote escaping (`shellQuote`). |
| W6 | Markup injection into watcher alert emails | **Still fixed in code (no change).** `escapeHtml` verified as a real escaper; all three alert call sites escape caller-supplied values. |
| W7 | Maintenance access with a false owner email | **Still fixed in code (no change).** The static `?key=` bypass is gone; minting requires a Supabase-verified owner Bearer token. |
| W8 | Model-role history injection into Gemini prompt | **Still fixed in code (no change).** All caller history is delivered as `user` turns. |
| W9 | Past-due users can create paid game projects | **Fixed further in this change (code).** The gate required a paid plan AND live status, but it still fell back to `profiles.plan` when the user had NO subscription row — and that column was client-writable before the freeze, which has not been verified as applied live. Any user without a subscription row could set plan='pro' from devtools and build paid games. The fallback is removed: the gate now reads `subscriptions` only, like `resolveUserPlan` everywhere else. No legitimate grant is lost — the admin console's "Make Pro" (`ownerSetUserPlan`) already mirrors every grant into a live `subscriptions` row. |
| W10 | Signed-in user can set the model's instructions | **Still fixed in code (no change).** Caller `system` messages are dropped; only the fixed platform policy is used. |

### Honest note on the scanner

Fixing code does not guarantee Lovable's list clears. The scanner is
static: it flags the *patterns* (`exec` with interpolated input, raw
SQL, `profiles.plan` reads) and cannot verify runtime gates
(`assertOwner` + live admin-portal grant) or that a migration was
applied to the live database. After this change is published, the
remaining live steps are still 1–5 above, then a fresh "Run checks".
Expect C2 (and possibly the migration-backed W2/W3/C4/C6 items, if the
SQL is still unapplied live) to keep appearing until those live steps
are done — and C2's `run_shell`/`run_sql` may keep appearing even
after, because those two actions are the owner's tool working as
designed, behind the owner-only gate.
