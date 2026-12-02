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

## Not yet checked, needs a code read
- Agent room read/post by anyone (critical)
- Workspace member can trigger unwanted project edits (critical)
- Signed-in user can make the app browse public websites / SSRF (critical)
- Vercel sign-in redirect, prompt injection, send visitors' data to any website, public profile search manipulation, preview script execution, war-room/private prompts, collaborator listing
- Maintenance access link: signing secret falls back to the service-role key and then to a static token. Should require a dedicated `MAINTENANCE_LINK_SECRET`.
- Dependencies: scan reports cross-spawn via @lovable.dev/mcp-js and @react-three/drei; repo already overrides `cross-spawn` to 7.1.0, but `npm ls` reports it invalid and `npm audit` shows 47 issues (2 critical: tinypool, vitest, both dev-only).

## Owner action required
Run the two new SQL files against the live Supabase project. The code in this repo does not apply them.
