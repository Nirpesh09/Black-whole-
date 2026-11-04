# Free API keys — verified research pack (Nov 4, 2026)

Files:
- free-llm-apis.md — 29 LLM chat providers
- free-search-apis.md — 29 search/web-data providers
- free-media-apis.md — 32 image/audio/vision providers
- free-platform-apis.md — 38 database/email/monitoring/weather/maps/finance providers
- no-card-verdicts.md — TRUE / FALSE / MIXED verdict per provider with the official quote

Total entries: 128 rows, ~110 distinct providers. 30 verified as genuinely usable with NO payment method.

## The uncomfortable headline
Most "top free API" lists online are stale or lying. Confirmed false this week:
- Cerebras — free credit only AFTER a verified card; "no permanently free tier"
- Together AI — no free trial at all, $15 minimum purchase
- GitHub Models — fully retired July 30, 2026
- Brave Search — card required to activate the "free" plan
- Alibaba DashScope / Qwen — trial tokens only after payment verification
- Baidu, Tencent, Volcano Ark, ModelScope — Chinese real-name ID required
- Google Custom Search API and Bing Web Search — both closed to new customers
- PlayHT — dead. Clipdrop — absorbed into Jasper. remove.bg — sunsetting Dec 2026

## The 15 worth wiring first (no card, useful, real)
| Provider | What | Free allowance | OpenAI-compatible |
|---|---|---|---|
| Groq | LLM + Whisper | generous, no monthly cap | yes |
| OpenRouter | LLM aggregator | free `:free` models | yes |
| Google AI Studio | Gemini Flash | free tier on Flash | no (native) |
| Cohere | LLM | 1,000 calls/mo | v2 native |
| AI21 | LLM | trial credits | no |
| NVIDIA NIM | 100+ models | dev credits | yes |
| SambaNova | LLM | free dev tier | yes |
| Jina AI | embeddings + reader | 10M tokens | yes |
| Tavily | agent search | 1,000/mo | no |
| Exa | semantic search | $10/mo credit | no |
| Firecrawl | crawl + search | 1,000/mo, keyless too | no |
| Cloudflare Workers AI | image + vision + whisper | 10,000 neurons/day | yes |
| Deepgram | speech | $200 never expires | no |
| AssemblyAI | speech | 185 hrs | no |
| Pollinations | images + text | keyless | yes |

## How a key goes live now
1. Get the key from the provider dashboard.
2. Add it in Lovable → More → Cloud → Secrets as `<PROVIDER>_API_KEYS` (comma separated for many keys).
3. Verify it actually answers: `node scripts/check-keys.mjs` (PASS/FAIL + latency per key).
4. The router round-robins across every key automatically — no code change.

Env names the router reads (comma-separated lists, round-robined): GROQ_API_KEYS, OPENROUTER_API_KEYS, POLLINATIONS_API_KEYS, LLM7_API_KEYS, XKIRO_API_KEYS, ZAI_API_KEYS, NVIDIA_API_KEYS, APMIX_API_KEYS, DAHL_API_KEYS, AGENTROUTER_API_KEYS, CLOUDFLARE_API_TOKEN. Excluded after verification: CEREBRAS (card to activate), TOGETHER (no free tier), BRAVE (card on free plan).
