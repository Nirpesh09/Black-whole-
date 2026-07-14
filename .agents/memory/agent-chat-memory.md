---
name: Agent chat memory upgrade
description: How the agent chat context system was upgraded for superagent-level depth
---

# Agent Chat Memory Upgrade

## Changes in src/routes/api/agent-chat.ts
1. Memory limit raised from 12 to 20 entries.
2. Recent action log: loads `agent_action_log` by `executed_at` (NOT `created_at` — that column doesn't exist). Injects into system prompt as "Recent actions taken in this session".
3. Rolling context summary: if messages.length > MAX_LIVE_MESSAGES (40), older messages are summarised via `callGeminiDirect` and injected before the live messages. Only live messages go to `convertToModelMessages`.
4. System prompt references prior actions naturally and asks agent to cite them conversationally.

**Why:** Long threads previously risked token limits; summarisation keeps continuity without overflow.

## Watch out
- `agent_action_log` uses `executed_at` not `created_at`. Always order by `executed_at`.
