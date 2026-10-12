# Connectors

One-click, real connections between your accounts and the black whole agent.

## Live now

| Service | How it connects |
|---------|-----------------|
| GitHub  | One-click OAuth (or a Personal Access Token with `repo` scope) |
| Stripe  | API key (Secret key, `sk_...`) — tested instantly on connect |
| Notion  | API key (Internal Integration Secret) — tested instantly on connect |
| Linear  | API key (Personal API key) — tested instantly on connect |

Keys are AES-256-GCM encrypted before storage and never returned to the browser.
GitHub OAuth tokens live in a service-role-only table.

## How the agent uses them

- The build agent's system prompt lists your real connected services each run,
  so it never claims a connection you do not have.
- If a run needs a service you have not connected, the activity panel shows a
  suggestion card with a Connect button.

## Coming soon

Google, Slack, Gmail, Discord (OAuth), plus per-project secrets management.
