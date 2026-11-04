# Free LLM chat/completions APIs — no payment method (Nov 2026)

Verified column means an official provider page confirmed the free tier this session.
"Check at signup" means the page was bot-walled or JS-only, so the claim is unproven.

| # | Provider | Free allowance | Card? | OpenAI-compatible base | Status |
|---|---|---|---|---|---|
| 1 | Groq | generous rate limits, no monthly cap on the free tier | NO | https://api.groq.com/openai/v1 | VERIFIED |
| 2 | Cohere | trial key, 1,000 calls/mo | NO | https://api.cohere.com/v2 | VERIFIED |
| 3 | OpenRouter | `:free` model variants, daily caps (~50-1000 req/day) | NO | https://openrouter.ai/api/v1 | VERIFIED |
| 4 | AI21 | free trial credits | NO | https://api.ai21.com/studio/v1 | VERIFIED |
| 5 | Google AI Studio (Gemini) | free tier on Flash models (RPM/TPM/RPD), no card | NO | https://generativelanguage.googleapis.com/v1beta | probable VERIFIED |
| 6 | Mistral La Plateforme | free tier on small models | phone verification likely | https://api.mistral.ai/v1 | check at signup |
| 7 | NVIDIA NIM (build.nvidia.com) | free dev credits, 1,000+ hosted models | NO | https://integrate.api.nvidia.com/v1 | check at signup |
| 8 | SambaNova Cloud | free developer tier, fast Llama | NO | https://api.sambanova.ai/v1 | check at signup |
| 9 | Jina AI | 10M free tokens, embeddings + reader | NO | https://api.jina.ai/v1 | probable NO card |
| 10 | Z.ai (GLM) | free GLM flash models | international: no card | https://api.z.ai/api/paas/v4 | check at signup |
| 11 | Moonshot (Kimi) | signup trial credit | NO | https://api.moonshot.ai/v1 | check at signup |
| 12 | SiliconFlow | several models free of charge | international: card sometimes | https://api.siliconflow.com/v1 | check at signup |
| 13 | Hyperbolic | $1 credit + free tier RPM | NO | https://api.hyperbolic.xyz/v1 | check at signup |
| 14 | Novita | trial credits | unverified | https://api.novita.ai/v3/openai | check at signup |
| 15 | Fireworks | small one-off free credit | NO | https://api.fireworks.ai/inference/v1 | mixed |
| 16 | Upstage | $10 credit, console asks for payment method | mixed | https://api.upstage.ai/v1 | mixed |
| 17 | Cloudflare Workers AI | 10,000 neurons/day free | NO | https://api.cloudflare.com/client/v4/accounts/{acct}/ai/v1 | mixed (some models gated) |
| 18 | Pollinations | keyless text + image endpoints | NO KEY | https://gen.pollinations.ai/v1 | keyless works |
| 19 | Ollama Cloud | small free allowance with account | NO | https://api.ollama.com/v1 | check at signup |
| 20 | OVHcloud AI Endpoints | trial tokens, Public Cloud may need a card | mixed | https://oai.endpoints.kepler.ai.cloud.ovh.net/v1 | mixed |
| 21 | Scaleway Generative APIs | 1,000,000 free tokens | card + KYC for normal limits | https://api.scaleway.ai/v1 | mixed |
| 22 | Hugging Face Router | free accounts no longer get monthly inference credits | card for credits | https://router.huggingface.co/v1 | no free credits |
| 23 | Cerebras | EXCLUDED — $5 only after a card; no permanent free tier | YES | https://api.cerebras.ai/v1 | FALSE |
| 24 | Together AI | EXCLUDED — no free trial, $15 minimum | YES | https://api.together.xyz/v1 | FALSE |
| 25 | GitHub Models | EXCLUDED — service retired 2026-07-30 | n/a | dead | DEAD |
| 26 | DeepInfra | EXCLUDED — no free credit | YES | https://api.deepinfra.com/v1/openai | FALSE |
| 27 | Alibaba DashScope / Qwen | trial tokens only after account payment verification | YES | https://dashscope-intl.aliyuncs.com/compatible-mode/v1 | FALSE |
| 28 | Baidu Qianfan / Tencent Hunyuan / Volcano Ark | CN real-name verification required | YES | various | FALSE (CN ID required) |
| 29 | ModelScope | CN real-name verification | YES | https://api-inference.modelscope.cn/v1 | FALSE (CN ID required) |

## What this means practically
- The pool can grow with genuinely free, OpenAI-compatible providers: Groq, OpenRouter, Cohere, AI21, Google AI Studio, NVIDIA NIM, SambaNova, Jina, Z.ai, Moonshot, SiliconFlow, Hyperbolic, Pollinations, Cloudflare.
- The "famous free" ones in most blog lists are fake: Cerebras, Together, GitHub Models, Brave, DashScope.
- Adding a provider is now a paste into `<NAME>_API_KEYS` (comma separated) — the router rotates across all keys.
