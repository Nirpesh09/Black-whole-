# One agent, provider keys, real usage, Vercel publish

## What the code actually shows right now (verified this turn)

Usage search across the whole `src` tree for the five files listed for deletion:

| File | Real references | Verdict |
| --- | --- | --- |
| `ExecutionChecklist.tsx` | imported by `src/components/workspace/BuildChat.tsx` | **IN USE — will not delete** (it is the surviving path's checklist) |
| `ThinkingStatus.tsx` | none | dead, delete |
| `ActivityChecklist.tsx` | none | dead, delete |
| `SuperagentThinking.tsx` | none | dead, delete |
| `BuildProgress.tsx` | none | dead, delete |
| `ActivityStream.tsx` (extra find) | none | dead, delete |

Other confirmed facts:
- `/agent` is currently the real primary destination: linked from the homepage nav and feature grid, `/success`, `/reset-password`, `/onboarding`, and the admin consoles.
- The `index.html`-only fallback exists in `agent-chat.ts:627` (the dying path). `build-chat.ts:197` has a *different*, benign use: it reconstructs files for legacy projects saved before durable file records existed — not a failure-masking fallback. It will be left for legacy reads but a genuine generation failure will be made explicit.
- There is an existing encrypted secret store (`agent_secrets`) but no per-provider connection table, no custom provider support, and no Vercel code anywhere.
- `ai-models.ts` currently exposes only two curated modes (Power / Max).

## Section 0 — consolidate to one agent

- `/agent` and `/agent/$threadId` become redirects to the user's most recent project workspace (`/workspace/$projectId`), creating a project when the user has none.
- Update every real link (`index.tsx` nav + feature grid, `success.tsx`, `reset-password.tsx`, `onboarding.tsx`, `secure-admin-access.tsx`, `AdminConsole.tsx`) so no dead links remain.
- Delete: `AgentChat.tsx`, `agent.$threadId.tsx`, `src/routes/api/agent-chat.ts`, plus components used only by that path after re-verification (`MentionDropdown`, `LivePreviewPanel`, `ExecutionLog`, `AgentOrb`, `AgentSidebar`, `CommandPalette`, `agent-context`, `SuperagentThinking`, `ThinkingStatus`, `ActivityChecklist`, `BuildProgress`, `ActivityStream`). Anything still referenced by `BuildChat.tsx` stays.
- The `/agent/settings`, `/agent/files`, `/agent/memory`, `/agent/connectors` sub-pages move to `/settings`-style routes or are folded into the workspace, whichever keeps their existing components alive without the dead shell.
- Database tables (`agent_threads`, `agent_messages`, `agent_memory`, …) are left untouched — no user data removed.
- In `build-chat.ts`, a failed structured multi-file generation now emits a real `error` step carrying the real model/gateway error and stops; it never writes a synthetic single-file project.

## Section 1 & 2 — provider modal in the prompt bar

- New table `user_provider_connections` (user_id, provider, label, base_url, api_format, encrypted key, verified_at, available_models jsonb) with RLS scoped to the owner and grants.
- Clicking **Model** in the BuildChat prompt bar opens a full provider modal: Anthropic, Google, Mistral, OpenAI, OpenRouter, DeepSeek, Together AI, Amazon Bedrock, and Custom Provider.
- Each row: API key field + **Test Connection** that makes a real minimal request to that provider and stores the real model list it returns. Failures show the real provider error.
- OpenAI shows two side-by-side options: **Use API key**, and **Connect with Codex CLI** attempting the device-code flow (real code + authorization link + polling). As discussed, this endpoint is unofficial — if OpenAI rejects it the UI reports the real error and the API-key path remains.
- Custom Provider: label, base URL, key, API-format dropdown (OpenAI-compatible / Anthropic-compatible / custom), verified by a real request before saving; appears under a "Custom" group in the picker.
- Free tier: platform Gemini until a key is connected. Premium: platform models available immediately with no key, own keys optional.
- Connected models appear in the picker instantly via query invalidation — no reload. `build-chat.ts` routes the run through the user's connection when a BYOK model is selected.

## Section 3 — real usage

- After each build, read real usage/quota from response headers or the provider's real usage endpoint where one exists (OpenAI, Anthropic, OpenRouter, Mistral) and show it next to the model picker.
- Providers with no exposed usage show "Usage tracked in your <Provider> dashboard" with a real link. No numbers are ever invented.
- Platform Gemini keeps the existing metering and non-blocking warning.

## Section 4 — Vercel publish

- Real Vercel OAuth flow (`/api/public/vercel/callback`) using `VERCEL_CLIENT_ID` / `VERCEL_CLIENT_SECRET`, which you will add as secrets; the returned token is stored encrypted per user.
- **Publish** uploads the project's real generated files through Vercel's deployment API, then polls the real status endpoint: queued → building → READY, showing the real live URL with Visit / Copy actions, or the real Vercel build log on failure.
- The Vercel project id is stored on the project row, so later publishes show **Update live site** and redeploy the same project instead of creating a duplicate.

## Verification I will report back

Real search output per deleted file, the redirect check for `/agent`, the failure-state behaviour in `build-chat.ts`, and live results for provider connect / test connection / usage display / Vercel publish + redeploy. Anything I cannot exercise without your credentials (Vercel OAuth secrets, a real Mistral/OpenAI key) will be reported as untested rather than assumed passing.
