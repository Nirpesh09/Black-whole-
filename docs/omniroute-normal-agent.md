# Normal Agent: OmniRoute-only text inference

This is an opt-in integration, not a hosted gateway. See the upstream [installation instructions](https://github.com/cheaper-inference/OmniRoute#quick-start). Provision a persistent service with an audited, pinned release and a protected HTTPS endpoint. Do not publish its dashboard or credentials. Configure only authorized, zero-price upstream models with tool calling, streaming and structured output. Disable paid routes, automatic paid fallback and lossy compression; create an explicit free-only combo and restrict the gateway credential to it. The application cannot verify upstream commercial eligibility or pricing by combo name.

Set the following server-only Lovable build/runtime secrets:
- NORMAL_AGENT_INFERENCE=omniroute
- OMNIROUTE_BASE_URL=https://your-gateway.example/v1
- OMNIROUTE_GATEWAY_KEY=(gateway-generated authentication credential)
- OMNIROUTE_FREE_COMBO=(the exact restricted combo name)

No direct AI provider key is needed for the integrated text paths. The Normal Agent ignores legacy model picks and retains house credit accounting. The Game Agent and Superagent are not migrated. Image generation is explicitly unavailable in this mode rather than silently using a separate provider. Existing research and other non-inference services may still require their own credentials. Rollback: unset NORMAL_AGENT_INFERENCE; leave the old provider secrets intact until production acceptance is complete.

## Release gate

Run TypeScript, lint, Vitest and production build. With direct provider keys absent in an isolated staging environment, verify a chat, plan, new website, multi-file edit, structured brief, sub-agent, tool call/result, interrupted stream, quota exhaustion, background resume and failed-run refund. Inspect gateway traffic for all AI calls and verify no direct provider requests or paid fallback. Verify long-run context limits and provider failover before enabling on production. Test image replacement UX, existing model picker behavior and unrelated agents. Do not delete production keys or enable the flag until these checks pass.
