# What practitioners actually say — free LLM/API access, 2026

Method note: Reddit's HTML/JSON endpoints block bots (403). Post + comment text was pulled via
`reddit.com/comments/<id>.rss` and `reddit.com/r/<sub>/search.rss` (Atom feeds, 200 OK), plus the
Hacker News Algolia API. Every quote below is from fetched page content, not from memory.
All threads dated 2026 unless marked.

## Core signal collected so far (pass 1)

### Groq — WORKS, but model churn is the real complaint
- Thread: "After running an LLM pipeline on free tier Groq and local Ollama for two months, here's
  where local actually lost" — r/LocalLLaMA, 2026-03-18
  https://www.reddit.com/r/LocalLLaMA/comments/1rx4i1n/after_running_an_llm_pipeline_on_free_tier_groq/
  Quote (OP /u/39th_Demon): "Ran it on Llama-3.3-70b-versatile on Groq free tier ... Local won on
  privacy, cost and not worrying about quotas per session ... The other thing nobody talks about is
  how free tier models get retired qui[ckly]"
  Follow-up by same user: "the retirement issue bites regardless of age though."
  → Verdict: genuinely free, no card, fast; risk = model deprecation + per-session quota.

### OpenRouter — WORKS but free tier is widely called borderline unusable
- r/AgentZero, 2026-09-02 (49-provider audit thread), comment /u/okram 2026-09-06:
  "Openrouter is unfortunately often so rate limited that I find out unusable."
  https://www.reddit.com/r/AgentZero/comments/1w557h5/49_ai_api_providers_audited_in_2026_28_are_still/p85k715/
- r/openrouter: "should i top up my credit to use free models ?" — "i got error, i need to top up
  credit minimal $10 to use free models for daily use or i will get some limit."
  https://www.reddit.com/r/openrouter/comments/1sj6rpx/should_i_top_up_my_credit_to_use_free_models/
- HN "Tell HN: Tips for (mostly) free agentic coding setup", 2026-02-17, /u/everlier:
  "You need to top up your account by ~$10, though, to avoid rate limits as they are applied based
  on your balance. After that ... use Model IDs with `:free` postfix and your balance will not be
  consumed"
  https://news.ycombinator.com/item?id=47046601
  Same post: free models are "at the expense of storing and using everything you send to them".
  → Verdict: works keyless-card-wise, but de-facto card-gated for usable throughput; data used for training.

### Cerebras — DEAD as a free tier (confirmed by user email, not marketing)
- HN "Cerebras discontinue its free tier plan", 2026-07-16, /u/TheJCDenton quoting Cerebras email:
  "The current free API tier will remain available to you until August 17, 2026. On that date, your
  account will be transitioned to the new free credit-based experience. You'll be required to add a
  payment method to unlock $5 in free credits to continue to use the service."
  https://news.ycombinator.com/item?id=48941271
  Reply /u/rvz: "No surprises. Wall Street demands growth and the freebies are taken way."
  → Verdict: TRAP for "no credit card" lists. Still repeated by listicles.

### Google AI Studio / Gemini — WORKS free, but limits tightened hard in 2026
- r/LocalLLaMA, 2026-04-03, "Seeking a free LLM API with high rate limits for a Discord bot":
  "I previously used Google Gemini Flash models and was very happy with the quality. However the
  recent rate limits have become too restrictive and my bot frequently hits the quota making it
  unusable for my users."
  https://www.reddit.com/r/LocalLLaMA/comments/1sbrhkx/seeking_a_free_llm_api_with_high_rate_limits_for/
- HN 2025-12-31 "The Gemini AI Studio 'Context Tax': How a 10-word prompt cost me £121":
  free tier in AI Studio, then adding an API key silently bills the ENTIRE replayed history at paid
  rate ("billed for 170,000,000 tokens ... £121.29").
  https://news.ycombinator.com/item?id=46440008
  (Caveat: commenters flagged the write-up as AI-polished; the billing mechanism claim is the
  substantive part. Treat as "watch your context replay", not as a verified invoice.)
  → Verdict: best free quality-per-effort, but RPD ceilings and a real bill-shock path.

## Corrections applied to the catalog after this pass

| Provider | What the community says | Change made |
|---|---|---|
| Cerebras | Card required since 2026-08-17, confirmed in Cerebras' own email to users (HN 48941271) | Kept `card: yes`, marked as a trap row |
| OpenRouter | `:free` models work but rate limits are balance-based; users report needing ~$10 to use them daily; prompts used for training | Kept `card: no`, added caveat + trap flag on the marketing claim |
| Google AI Studio | Free but RPD tightened through 2026; adding a key after using Studio can bill replayed history | Kept `card: no`, added quota + bill-shock note |
| Groq | Genuinely free and fast; models retired often | Kept `card: no`, added churn note |
