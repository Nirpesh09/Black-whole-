# Live keyless / free-tier endpoint probe — 2026-11-04 10:56 UTC

**Probe host:** AWS EC2, Boardman/Oregon US, `44.249.191.213`, **AS16509 — a datacentre IP**.
This matters: Cloudflare-fronted APIs often hard-block DC ranges even when they work fine from residential IPs. Everything below was probed from that DC IP, so these results are the *pessimistic* case.
**Credentials used:** none. No `Authorization`, `X-API-Key`, or `api_key` parameter was sent on any request.
**Method:** live `curl` 7.88.1, HTTP/2, `--compressed`, 25s timeout, `Mozilla/5.0 (X11; Linux x86_64) research-probe/1.0`.
**Repeatability:** every row was run 3x consecutively after its initial call; statuses were identical on all 3 runs unless noted in *Notes*.

---

## 1. Verdict table

| # | Endpoint | Method | HTTP | Latency | Size | Content snippet (first 120 chars) | Verdict |
|---|---|---|---|---|---|---|---|
| 1a | `text.pollinations.ai/hello` | GET | **200** | 0.28 s | 39 B | `Hey there! What's on your mind today?` | **WORKING-KEYLESS** |
| 1b | `image.pollinations.ai/prompt/a cat?width=256&height=256` | GET | **200** | 0.32 s | 15,121 B | `FF D8 FF E1` … valid **JPEG**, ends `FF D9` (verified by magic bytes) | **WORKING-KEYLESS** |
| 2 | `api.firecrawl.dev/v2/search` | POST | **200** | 0.45 s | 35,283 B | `{"success":true,"data":{"web":[{"url":"https://www.speedtest.net/","title":"Speedtest by Ookla…` | **WORKING-KEYLESS** |
| 3 | `r.jina.ai/https://example.com` | GET | **200** | 0.15 s | 1,006 B | `Title: Example Domain URL Source: https://example.com/ Published Time: Sun, 01 Nov 2026 22:43:12 GMT Markdown Content: T…` | **WORKING-KEYLESS** |
| 4 | `hn.algolia.com/api/v1/search?query=test&tags=story` | GET | **200** | 0.29 s | 33,362 B | `{"exhaustive":{"nbHits":false,"typo":false},"exhaustiveNbHits":false,"exhaustiveTypo":false,"hits":[{"_highlightResult":…` | **WORKING-KEYLESS** |
| 5 | `en.wikipedia.org/w/api.php?action=query&list=search&srsearch=test&format=json` | GET | **200** | 0.37 s | 1,437 B | `{"batchcomplete":"","continue":{"sroffset":10,"continue":"-"},"query":{"searchinfo":{"totalhits":340751,…` | **WORKING-KEYLESS** |
| 6 | `api.open-meteo.com/v1/forecast?…&current=temperature_2m` | GET | **200** | 0.68 s | 220 B | `{"latitude":52.512604,"longitude":13.419517,"generationtime_ms":0.0312,"utc_offset_seconds":0,"timezone":…` | **WORKING-KEYLESS** |
| 7 | `api.iconify.design/mdi:home.svg` *(exact URL as given)* | GET | **404** | 0.06 s | 0 B | *(empty body)* — colon form is not a valid path; one early request returned a transient CF 403 | **URL FORM WRONG — see 7b** |
| 7b | `api.iconify.design/mdi/home.svg` *(correct form)* | GET | **200** | 0.05 s | 158 B | `<svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" d="M10 20v-6h4…` | **WORKING-KEYLESS** |
| 8 | `api.dicebear.com/9.x/initials/svg?seed=Test` | GET | **200** | 0.22 s | 595 B | `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><metadata xmlns:rdf="…` | **WORKING-KEYLESS** |
| 9 | `nominatim.openstreetmap.org/search?q=Berlin&format=json` + UA w/ `example.com` | GET | **403** | 2.04 s | 75 B | `Access denied. See https://operations.osmfoundation.org/policies/nominatim/` | **UA REJECTED — see 9b** |
| 9b | same, UA `research-probe/1.0` | GET | **200** | 0.04 s | 1,050 B | `[{"place_id":145205353,"licence":"Data © OpenStreetMap contributors, ODbL 1.0. http://osm.org/copyright","osm_type":"relation"…` | **WORKING-KEYLESS** (needs a real UA) |
| 10 | `api.stackexchange.com/2.3/questions?site=stackoverflow&pagesize=1` | GET | **200** | 0.12 s | 508 B | `{"items":[{"tags":["c++","windows","dll","c++17","stdasync"],"owner":{"account_id":4732471,…` | **WORKING-KEYLESS** |
| 11 | `hn.algolia.com/api/v1/items/1` | GET | **200** | 0.28 s | 993 B | `{"author":"pg","children":[{"author":"sama","children":[{"author":"pg","children":…` | **WORKING-KEYLESS** |
| 12 | `api.github.com/repos/Nirpesh09/black-whole-` | GET | **404** | 0.16 s | 121 B | `{"message":"Not Found","documentation_url":"https://docs.github.com/rest/repos/repos#get-a-repository","status":"404"}` | **REPO DOES NOT EXIST** (API itself is live) |
| 13 | `api.groq.com/openai/v1/models` | GET | **401** | 0.06 s | 96 B | `{"error":{"message":"Invalid API Key","type":"invalid_request_error","code":"invalid_api_key"}` | **NEEDS-KEY-ENDPOINT-LIVE** ✅ |
| 14 | `openrouter.ai/api/v1/models` | GET | **200** | 0.07 s | 80,473 B | `{"data":[{"id":"tencent/hy4","canonical_slug":"tencent/hy4-20261104","hugging_face_id":"te…` | **WORKING-KEYLESS** (public catalogue) |
| 15 | `generativelanguage.googleapis.com/v1beta/models` | GET | **403** | 0.13 s | 248 B | `{"error":{"code":403,"message":"Method doesn't allow unregistered callers (callers without established identity)…` | **NEEDS-KEY-ENDPOINT-LIVE** ✅ (403, not 400) |

**Totals — 15 targets, 17 rows:** 11 working keyless (incl. 2 corrected URLs) · 2 live-but-key-gated · 1 URL-form error (works when fixed) · 1 real repo-not-found · **0 dead**.

---

## 2. Payload depth (is it actually usable, or just a 200?)

| Endpoint | Real usable content confirmed |
|---|---|
| Pollinations text | Coherent reply to the path prompt; `text/plain`. `/hello` returns a greeting, not an error page. |
| Pollinations image | Genuine 256x256 JPEG (15 KB), valid JFIF/Exif header + EOI trailer. Not a placeholder. |
| Firecrawl v2 search | `success:true`, **10 real ranked web results** with `url`/`title`/`description`; response carries `creditsUsed` and `id`. `limit:2` → `creditsUsed:2`, so anonymous calls do draw from a credit pool. |
| Jina Reader | Clean Markdown extraction of example.com incl. `Title:`, `URL Source:`, `Published Time:` and body. |
| HN Algolia search | `nbHits: 700,595` for "test", 20 hits returned, real story titles. |
| Wikipedia | `totalhits: 340,751`, real titles/snippets. |
| Open-Meteo | Live `temperature_2m` block for Berlin (52.51, 13.42), elevation 38 m. |
| Iconify | Real Material Design home icon path data. |
| DiceBear | Real `initials` SVG avatar with RDF metadata. |
| Nominatim | Real Berlin result: `place_id 145205353`, OSM relation 62422, `lat 52.5173885 / lon 13.3951309`. |
| StackExchange | Real SO question + `quota_remaining: 294` (300/day anonymous, shrinking as expected). |
| HN Algolia item | Real comment tree rooted at `pg`'s item 1. |
| OpenRouter | **455 models, 18 free** (`:free` suffix / zero prompt price), e.g. `recursive/flint-v1.0:free`, `nvidia/nemotron-3.5-super-vl:free`, `liquid/lfm-2.5-2.6b:free`. |

---

## 3. Anomalies worth knowing before you wire these up

1. **Iconify (7) — the documented URL in the brief is wrong.** `mdi:home.svg` is **404 on every one of 6 repeat calls**. Iconify's API takes a slash: `/mdi/home.svg` → 200. The 403 seen on the very first call was a **transient Cloudflare challenge**, not reproducible; steady state is a clean 404 from CF's origin with `access-control-allow-origin: *`. **Not a datacentre block.**

2. **Nominatim (9) — the block is UA-based, not IP-based.** Systematically tested: default `curl/7.88.1` → **200**; Chrome UA → **200**; `research-probe/1.0` → **200**; `research-probe/1.0 (contact: research@example.com)` → **403**. Nominatim rejects any UA containing `example.com` (anti-abuse). Response is Varnish `403 text/plain`, `retry-after: 0`. With a genuine contact UA it works from this DC IP with no Cloudflare interference. **Action: use a real, non-placeholder contact address, ≤1 req/s.**

3. **GitHub (12) — 404 is real, not a probe artefact.** Control `api.github.com/repos/torvalds/linux` → **200**; `x-ratelimit-limit: 60`, `remaining: 54` (counts down normally) → API healthy and unauthenticated tier active. `users/Nirpesh09` → **200** (account exists, 8 public repos: `astro-platform-starter`, `Cool-X`, `new-project`, `nirpesh-ai`, `Nirpesh-Max-Motion`, `Nirpesh09`, `NirpeshAI`, `Robo-Master`). **None is named `black-whole-`** — trail check: no public repo by that name. Private repos also return 404 unauth, so it may exist privately.

4. **Groq (13) — 401 exactly as predicted, endpoint healthy.** Clean JSON `invalid_api_key`, no Cloudflare interstitial despite `server: cloudflare` + `cf-ray`. Key-gating is application-level, so a key will work from a DC IP.

5. **Gemini (15) — 403, not the 400 expected.** `PERMISSION_DENIED` / "Method doesn't allow unregistered callers… Please use API Key". Confirms the endpoint is live and gated. Google prefers 403 over 400 for missing identity here; treat 403 as "needs key", not "broken".

6. **Pollinations burst limit discovered (not in the brief).** 8 rapid text calls → last returned **402**. Re-probing the same URL seconds later → **200**; after a 20 s cooldown, 3/3 → **200**. So it *is* rate-limited under burst but self-heals; it is not a paid-wall. Keep text calls ≲1/sec. Firecrawl tolerated 8 rapid POSTs (8/8 = 200) with no `RateLimit-*` headers exposed; Jina 5/5 = 200.

7. **Cloudflare from a datacentre IP — nothing was blocked.** 8 of 15 hosts are Cloudflare-fronted (`pollinations` x2, `r.jina.ai`, `iconify`, `stackexchange`, `groq`, `openrouter`; `dicebear` is BunnyCDN). **All returned real application responses from this AWS IP** — no "Just a moment", no 1020, no challenge pages, no `cf-mitigated` headers. The only CF-served 403 was the one-off Iconify flake in (1). DiceBear (`BunnyCDN-WA1`) and Nominatim (`nginx`/Varnish) are not Cloudflare at all. Notably `firecrawl` and `open-meteo` return no `server` header and no `cf-ray`.

---

## 4. Practical read

**Safe to depend on with no key and no signup, today:** HN Algolia (search + items), Wikipedia, Open-Meteo, StackExchange (300/day/IP), DiceBear, Iconify (`/set/name.svg`), OpenRouter `/models` (catalogue only — inference still needs a key), Jina Reader, Pollinations (both), Firecrawl `/v2/search`.

**Caveats that will bite in production:**
- **Firecrawl keyless is a credit pool**, not unlimited — `creditsUsed` is reported per call. Fine for prototyping; budget for a key at volume.
- **StackExchange anonymous quota is 300/day per IP**, shared across your whole egress IP. At `quota_remaining: 294` after a few probes, a shared NAT can exhaust it quickly.
- **Nominatim needs a real UA + ≤1 req/s** and is explicitly not for bulk geocoding. Use a self-hosted or paid geocoder if you need volume.
- **Pollinations 402s under burst** — add a 1s delay / single-flight.
- **OpenRouter `/models` is free but inference is not**; the 18 `:free` models still need a key to call.
- **No keyless option at all** for GitHub repo metadata (60 req/hr unauth ceiling), Groq, or Gemini — those three are key-gated by design.
