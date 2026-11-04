# Free-tier image, audio and vision APIs (verified Nov 2026)

## Headline corrections
1. Google AI Studio image generation is NOT free. Every image model shows "Free Tier: Not available"; free tier exists for Gemini Flash vision and TTS only.
2. PlayHT is dead (play.ht does not resolve). Clipdrop is now part of Jasper (self-serve API gone). remove.bg sunsets into Leonardo.AI on 2026-12-01.

## Table
| # | Provider | Category | Free quota | Card? | API base | Verified |
|---|---|---|---|---|---|---|
| 1 | Pollinations | IMG/TXT/AUD | keyless model list; legacy image endpoint returns real JPEG with no key | No | https://gen.pollinations.ai , https://image.pollinations.ai | pollinations.ai |
| 2 | Hugging Face Inference | IMG/AUD/VIS | free users get no monthly credits (PRO $2/mo) | Yes for credits | https://router.huggingface.co | docs/inference-providers/pricing |
| 3 | Stability AI | IMG | 25 free credits (~$0.25) | No | https://api.stability.ai | platform.stability.ai/pricing |
| 4 | Replicate | IMG/VID | select models free then billing prompt | Yes after trial | https://api.replicate.com/v1 | replicate.com/pricing |
| 5 | fal.ai | IMG/VID | no standing free tier | Yes for real use | https://fal.run | fal.ai/pricing |
| 6 | Leonardo | IMG/VID | API credits must be purchased | YES | https://cloud.leonardo.ai/api/rest/v1 | docs.leonardo.ai |
| 8 | remove.bg | IMG | 50 calls/month (preview) | No | https://api.remove.bg/v1.0/removebg | remove.bg/api |
| 9 | DeepAI | IMG | free web tier only; API is Pro | web free / API yes | https://api.deepai.org/api/ | deepai.org/pricing |
| 10 | Segmind | IMG/VID | $10 starter | unverified | https://api.segmind.com/v1 | segmind.com/pricing |
| 13 | Cloudflare Workers AI | IMG/VIS/STT/TTS | 10,000 Neurons/day (flux-1-schnell, llama vision, Whisper) | NO | https://api.cloudflare.com/client/v4/accounts/{acct}/ai/run/ | developers.cloudflare.com/workers-ai/platform/pricing |
| 14 | Google AI Studio | VIS/STT/TTS | vision + TTS free; image models NOT available | No | https://generativelanguage.googleapis.com/v1beta | ai.google.dev/gemini-api/docs/pricing |
| 15 | ElevenLabs | TTS/STT | 10,000 credits/mo (non-commercial) | No | https://api.elevenlabs.io/v1 | elevenlabs.io/pricing |
| 16 | Deepgram | STT/TTS | $200 credit, never expires, no card | NO | https://api.deepgram.com/v1 | deepgram.com/pricing |
| 17 | AssemblyAI | STT | 185 hrs pre-recorded + 333 hrs streaming | NO | https://api.assemblyai.com/v2 | assemblyai.com/pricing |
| 18 | Speechmatics | STT/TTS | $100 credits, no card | NO | https://asr.api.speechmatics.com/v2 | speechmatics.com/pricing |
| 19 | Cartesia | TTS/STT | 20K credits/mo | No | https://api.cartesia.ai | cartesia.ai/pricing |
| 22 | Groq | STT/TTS/VIS | whisper-large-v3 2,000 req/day free | No | https://api.groq.com/openai/v1 | console.groq.com/docs/rate-limits |
| 23 | Unsplash | stock | 50 req/hour demo | No | https://api.unsplash.com | unsplash.com/documentation |
| 24 | Pexels | stock | 200/hour, 20,000/month | No | https://api.pexels.com/v1 | pexels docs (localized) |
| 25 | Pixabay | stock | 100 req/60s | No | https://pixabay.com/api/ | pixabay.com/api/docs |
| 26 | Giphy | GIF | 100 calls/hour beta | No | https://api.giphy.com/v1 | developers.giphy.com |
| 27 | Iconify | icons | free public API, 300k icons | NO KEY | https://api.iconify.design | iconify.design/docs/api |
| 28 | DiceBear | avatars | free non-commercial | NO KEY | https://api.dicebear.com/9.x | dicebear docs |
| 29 | OCR.space | OCR | 25,000 req/mo, 500/day | NO | https://api.ocr.space/parse/image | ocr.space/ocrapi |
| 30 | Mindee | OCR | trial only, paid after | Yes | https://api.mindee.net/v1 | mindee.com/pricing |
| 31 | Google Vision | VIS/OCR | 1,000 units/mo free WITH billing account | YES | https://vision.googleapis.com/v1 | cloud.google.com/vision/pricing |
| 32 | Tesseract | OCR | unlimited self-host | No | local | github.com/tesseract-ocr |

## Best for "generate images AND read screenshots"
1. Cloudflare Workers AI (only one covering image gen + vision + Whisper on one no-card key)
2. Pollinations (image URL with zero signup)
3. Google AI Studio (best screenshot understanding + free TTS, no free image gen)
4. OCR.space (predictable 25k/mo screenshot OCR; test key `helloworld`)
5. Groq (free Whisper STT, 2k req/day)
6. Stability AI (quality fallback, 25 credits)
7. ElevenLabs (10k credits/mo TTS, non-commercial)
8. Deepgram ($200 non-expiring, also covers TTS)
