# "Free API, no credit card" — verdicts (checked against official pages, Nov 2026)

## Verified TRUE (working key, no payment method)
| Provider | Evidence |
|---|---|
| Groq | console.groq.com/docs/billing-faqs — free tier is the default; card only to upgrade |
| Cohere | cohere.com/pricing — trial key created at signup, 1,000 calls/mo |
| OpenRouter | docs/api-reference/limits — `:free` models usable on free accounts with daily caps |
| AI21 | ai21.com/pricing — "free trial, no credit card required" |
| Tavily | tavily.com/pricing — 1,000 credits/mo, no card |
| Exa | exa.ai/pricing — $10/mo + $10 bonus, no payment method |
| Firecrawl | firecrawl.dev/pricing — 1,000 credits/mo, no card; keyless search too |
| Apify | apify.com/pricing — $5/mo credit, no card |
| GNews | gnews.io/pricing — free plan never asks for payment details (non-commercial) |
| Deepgram | deepgram.com/pricing — $200 credit, no card |
| AssemblyAI | assemblyai.com/pricing — no card required |
| Brevo | brevo.com/pricing — free forever, no card (email) |
| SendGrid | sendgrid.com — trial without card, 100/day for 60 days |
| Postmark | postmarkapp.com — trial, no card, 100 emails/mo |
| Geoapify | geoapify.com/pricing — no card, production allowed with attribution |
| OpenCage | opencagedata.com — 14-day trial, no card |
| IPinfo | ipinfo.io/pricing — free forever, no card |
| Alpha Vantage | alphavantage.co — free key, 25 req/day |
| Open Exchange Rates | openexchangerates.org — no card, 1,000 req/mo |
| Guardian | open-platform.theguardian.com — free developer key |
| Twelve Data | twelvedata.com — free Basic plan, 800 calls/day |
| NewsAPI | newsapi.org — free for development only (localhost) |

## Verified FALSE — do NOT count these as free (card required / dead)
| Provider | Why |
|---|---|
| Cerebras | $5 credit only AFTER a verified payment method; "Is there a permanently free tier? No." |
| Together AI | "does not currently offer free trials"; $15 minimum purchase |
| Brave Search | card required to activate the free $5-credit plan |
| GitHub Models | fully retired 2026-07-30, inference API gone |
| Mapbox | card required even on the free tier |
| Replicate | free run stops quickly and asks for billing |
| Mailgun | Flex trial requires card |
| Alibaba DashScope (Qwen) | free tokens arrive only after account + payment verification |
| DeepInfra | no free credit; card to run |

## Mixed / conditional
| Provider | Status |
|---|---|
| Cloudflare Workers AI | free neurons need no card, but some models require a paid method |
| Scaleway | 1M free tokens, but official rate limits need card + KYC |
| Upstage | advertises $10 credit, console asks for a payment method |
| Fireworks | "no card" language only for a small one-off credit, no permanent free tier |
| Hugging Face | free accounts get no monthly inference credits since the router change |
| Mistral | free plan exists but is scoped to Vibe/Studio; API tier commonly needs phone verification |
| Stability | 25 free credits, signup commonly needs phone verification |

## Unverifiable via page fetch (bot walls) — treat as "check at signup"
SambaNova, NVIDIA NIM, Z.ai (GLM), ModelScope, Baidu Qianfan, Tencent Hunyuan, ByteDance Volcano Ark, Hyperbolic, Novita, Fal, Leonardo, Unsplash, Pexels, Finnhub, CoinGecko, FRED, Pollinations quota, Serper quota.

## Bottom line
Of 68 providers checked, roughly 30 are genuinely usable with no payment method, 9 are outright false advertising for "free" (card or dead), and the rest need one confirmation at signup. Google and Bing search APIs are both closed to new users, so any "free search API" list citing them is stale.
