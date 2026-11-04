# Free-tier search & web-data APIs (verified against official pages, Nov 2026)

## Critical status changes found
| Provider | Finding |
|---|---|
| Bing Web Search API | REMOVED (retired Aug 11 2025); replacement needs an Azure subscription + card. |
| Google Custom Search JSON API | CLOSED to new customers; 100/day only for existing accounts, sunset Jan 1 2027. |
| DuckDuckGo HTML | Bot-blocked: live test returned HTTP 202 anomaly page, zero results. |
| Reddit (unauthenticated) | Blocked: live test HTTP 403; needs registered app + OAuth. |
| Exa (keyless) | HTTP 402 Payment Required — free tier needs an account key. |
| Brave | Free tier is now $5 credit/month at $5/1k requests (~1,000 searches/mo), not a fixed 2,000/mo. |
| ScrapingBee | The 1,000 credits are a one-time trial, not monthly. |

## Table
| # | Provider | Free quota | Card? | Signup | API base | Auth | Notes |
|---|---|---|---|---|---|---|---|
| 1 | Brave Search | ~$5 credit/mo ≈ 1,000 req | dashboard login-gated | api-dashboard.search.brave.com/register | https://api.search.brave.com/res/v1/web/search | X-Subscription-Token | independent index |
| 2 | Tavily | 1,000 credits/mo | NO | app.tavily.com | https://api.tavily.com/search | Bearer tvly- | built for LLM agents |
| 3 | Serper | 2,500 queries one-time | NO | serper.dev | https://google.serper.dev/search | X-API-KEY | one-time, not monthly |
| 4 | SerpAPI | 250/mo | not stated | serpapi.com/users/sign_up | https://serpapi.com/search.json | api_key param | multi-engine fallback |
| 5 | Exa | $10 credit/mo (~2,500 lite searches) | NO | dashboard.exa.ai | https://api.exa.ai/search | x-api-key | semantic search |
| 6 | Firecrawl | keyless /search (10 req/min) + 1,000 credits/mo keyed | NO | firecrawl.dev | https://api.firecrawl.dev/v2/search | Bearer fc- | works with zero signup |
| 7 | Jina Reader | 20 RPM keyless, 500 RPM keyed | No | jina.ai | https://r.jina.ai/<url> | Bearer | page -> clean markdown |
| 8 | ScrapingBee | 1,000 credits one-time | NO | scrapingbee.com | https://app.scrapingbee.com/api/v1/ | api_key param | trial only |
| 9 | ScraperAPI | 1,000/mo (free plan) | NO | scraperapi.com | https://api.scraperapi.com/ | api_key param | 5 concurrent |
| 10 | Apify | $5 platform credit/mo | NO | apify.com | https://api.apify.com/v2/ | Bearer | actors marketplace |
| 11 | NewsAPI.org | 100/day | not stated | newsapi.org/register | https://newsapi.org/v2/everything | X-Api-Key | dev/testing only, 24h delay |
| 12 | GNews | 100/day | NO | gnews.io | https://gnews.io/api/v4/search | apikey param | non-commercial only |
| 13 | Mediastack | 100/month | not stated | mediastack.com/signup/free | http://api.mediastack.com/v1/news | access_key | non-commercial |
| 14 | Currents | 250/day | not stated | currentsapi.services | https://api.currentsapi.services/v1/latest-news | Bearer | best news free tier |
| 15 | The Guardian | 500/day | No | open-platform.theguardian.com/access | https://content.guardianapis.com/search | api-key param | dev key non-commercial |
| 16 | NYT | ~500/day (unverified) | No | developer.nytimes.com | https://api.nytimes.com/svc/search/v2/articlesearch.json | api-key | page JS-only |
| 17 | Reddit | OAuth only | No | reddit.com/prefs/apps | https://oauth.reddit.com/ | Bearer + UA | app registration needed |
| 18 | HN Algolia | no documented cap | NO KEY | - | https://hn.algolia.com/api/v1/search | none | read-only |
| 19 | Product Hunt | dev token | No | api.producthunt.com/v2/oauth/applications | https://api.producthunt.com/v2/api/graphql | Bearer | - |
| 20 | GitHub REST | 5,000/hr authenticated | No | github.com/settings/tokens | https://api.github.com/ | Bearer PAT | 60/hr unauth |
| 22 | StackExchange | 10,000/day | NO | stackapps.com | https://api.stackexchange.com/2.3/ | key param | honour backoff |
| 23 | Wikipedia/MediaWiki | no hard limit | NO KEY | - | https://en.wikipedia.org/w/api.php | none | descriptive UA required |
| 25 | Nominatim | 1 req/sec | NO KEY | - | https://nominatim.openstreetmap.org/search | UA + Referer | policy forbids use as generic geocoder in vibe-coding platforms |
| 27 | SearXNG public | instance dependent | NO | searx.space | https://<instance>/search?format=json | none | JSON disabled on most |

## Best stack for an agent needing live search
1. Tavily (primary), 2. Brave (independent index), 3. Firecrawl keyless (zero-config fallback), 4. Jina Reader (page extraction), 5. Exa (volume/semantic), 6. HN Algolia + Wikipedia (keyless safety net).
Total headroom ≈ 150+ real searches/day with no card anywhere.
