# How Black Whole agents learn from work

The goal is a different second attempt when the first one failed, and a useful first response when a customer returns. A changed preference should replace an old one. A successful check on one project should never count as evidence for another.

## Try it

Open **Settings → Skills → Agent memory** or **/agent/learned**. Choose Normal Agent, Game Agent or Superagent. Add a note, inspect a suggestion, correct a preference, remove a record or pause memory for subsequent requests. Pausing keeps the saved rows. Removing a row only removes that record. Neither action clears existing conversations or changes a run already in progress.

| In chat | Expected result |
| --- | --- |
| `/remember I prefer dark mode` | Save a durable preference for this agent. |
| `/remember for this project: The portfolio is for an architect` | Save a project note in Normal Agent or Game Agent. |
| `/recall architect` | Return matching approved notes, or say no match was found. |
| `/forget architect` | Remove one unambiguous match. With multiple matches, use the editor. |
| `याद रखो मुझे छोटे जवाब पसंद हैं` | Save a note using a Hindi command. |
| `I prefer concise updates` | Recognize a preference without requiring another model call. |
| `I prefer dark mode for this project` | Do not silently make this an account-wide preference. Use the project command to persist it. |

Use the editor for older records. Direct commands use the same bounded set of recent records as automatic retrieval. Save only details suitable for inclusion in future model requests. Do not paste secrets, authentication tokens or payment details. The filters catch common patterns and cannot guarantee detection of every sensitive value.

## Design decisions and research

| Research | Application in Black Whole | Limit |
| --- | --- | --- |
| [LangChain memory overview](https://docs.langchain.com/oss/python/concepts/memory) separates facts, experiences and procedures. | Stable preferences, project notes and check outcomes have separate storage slots. The agent chooses procedures from the existing skillbook. | Each agent has its own namespace. A user must deliberately repeat a preference to share it with a different agent type. |
| [Reflexion](https://arxiv.org/abs/2303.11366) studies learning from feedback retained across attempts. | The next similar task sees the last checked outcome and the count of consecutive failures. An unchecked write clears the current run’s evidence. | This changes future behavior through context and skill selection. It does not train model weights. |
| [Voyager](https://arxiv.org/abs/2305.16291) studies reuse of acquired skills and iterative improvement. | A previous pass can prioritize relevant, previously selected skills. Two consecutive failures add diagnostics and explicit build verification. Skill IDs come from a fixed list. | A pass is evidence for the whole attempt. It cannot establish which individual skill caused it. Models cannot install arbitrary code or expand their permissions. |
| [Anthropic on long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) describes practical handoffs and incremental checks. | Keep a compact record of the project topic and file types touched after checks pass. Use the actual project files for fresh work. | Categories are approximate. No source text, file names or tool output go into automatic check records. |
| [LongMemEval](https://arxiv.org/abs/2410.10813) tests recall, changes over time and abstention. [Anthropic on agent evaluation](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) separates the result of a task from a transcript. | The regression suite checks storage contents, isolation, replay, correction, missing information, repeated failures and recovery. | These are local product tests. No academic benchmark score or model-quality improvement is claimed. |
| [OpenAI on prompt injection](https://openai.com/safety/prompt-injections/) and [Supabase row security](https://supabase.com/docs/guides/database/postgres/row-level-security) inform the trust boundaries. | Keep recalled text out of system instructions. Restrict reads and edits by authenticated customer. A model may propose a lesson, and only the user can approve it. No model can trigger a deletion through the memory tool. | Stored text remains untrusted. Filters and prompt guidance complement database authorization. They do not guarantee model behavior. |
| [W3C technique C39](https://www.w3.org/WAI/WCAG22/Techniques/css/C39.html) describes reduced-motion support. | Normal Agent generates SVG paths from the live action, a numeric event seed and concurrency. Different operations produce distinct shapes. The status label remains available to screen readers. | A moving mark means an activity is running. It never estimates completion or reveals model reasoning. |

## What changes on the next run

Normal Agent and Game Agent look for a prior outcome for the same owner, agent, project and category. The categories are repairs, interface work, data work, game work and general builds. The engineering core stays first, and the initial selection is limited to six skills.

- After a pass, reuse relevant skills that were selected on the successful run. If none match, use the ordinary request-based selection.
- After a failure, prioritize debugging and testing. After repeated failures, add observability and build verification. A later pass resets the failure count.
- A missing check, a plan, a conversation, a cancelled stream or a run without changed files cannot produce a new checked outcome. Changing a file invalidates the current check result until another check runs.
- Model suggestions wait for customer approval regardless of confidence. Only direct preferences, narrow style signals, and fixed-format check records can enter approved memory without a review click.
- Superagent keeps its existing saved facts, custom instructions and chapters. New notes are scoped to the selected Superagent instance or deliberately shared across the customer's Superagents in the editor. The new pause switch also suppresses chapter use in chat. Existing conversation history and separately configured instructions remain available.

## Storage and rollout

Apply [the idempotent migration](../supabase/migrations/20261221093000_customer_agent_memory.sql) to the intended Supabase project before deploying this version. It creates the existing client contract on fresh installations and adds owner-only policies and an index. It does not erase existing rows. Normal Agent understands legacy untagged and `[studio]` notes. Game Agent understands `[game]` notes. Upgraded rows carry a versioned agent and scope prefix.

Keep the migration and app release coordinated. An older application cannot interpret the new prefixes and must not be used as a fallback reader once customers save scoped records. A missing or unreadable store disables learning for that request and reports failure for direct memory commands.

Each read considers up to 80 recent entries for the agent, 80 for the current project or instance and 40 legacy entries where applicable. A separate pause lookup keeps the opt-out effective even when there are many notes. Ranking combines keyword overlap, recency and scope. The final selection contains at most 12 distinct entries and 2,100 characters of note text. This uses the existing database and requires no new embedding or inference provider. It does not provide unrestricted semantic search.

Check the release using two customer accounts and two projects. Save a unique project note, close the tab, reopen and verify recall in the same project. Check that the second project and second account cannot recall it. Test approval and removal after reload. Run a small edit, inspect the real check result, then ask for a similar change. Verify that a stale heartbeat stops motion and that the operating system’s reduced-motion option produces a static mark.

## Reproduce the automated checks

```sh
npm ci --no-audit --no-fund
npx vitest run src/lib/__tests__/customer-memory.test.ts src/components/workspace/WorkSignature.test.tsx src/components/workspace/RunMotion.test.tsx
npx vitest run
npx tsc --noEmit
npm run build
```
