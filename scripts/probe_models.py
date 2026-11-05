#!/usr/bin/env python3
"""Probe {base}/models for a list of candidate OpenAI-compatible providers.

A 401/403 means: the endpoint exists and really wants a bearer key. That is a
live, OpenAI-compatible inference API. 200 also counts (public listing).
404 / 405 / DNS failure / timeout means it is NOT an OpenAI-compatible host and
is dropped — we never put an endpoint in the catalog on faith.

Usage: probe_models.py candidates.json > probe_results.json
"""
import concurrent.futures as cf
import json
import ssl
import sys
import urllib.error
import urllib.request

UA = "BlackWholeCatalog/1.0 (+https://blackwhole.online)"
OK = {200, 401, 403, 400, 422}  # 400/422: endpoint exists, rejected the empty key


def probe(row):
    base = row["baseUrl"].rstrip("/")
    url = f"{base}/models"
    req = urllib.request.Request(url, headers={"Authorization": "Bearer ", "User-Agent": UA})
    ctx = ssl.create_default_context()
    try:
        with urllib.request.urlopen(req, timeout=15, context=ctx) as r:
            return {**row, "status": r.status, "live": True}
    except urllib.error.HTTPError as e:
        return {**row, "status": e.code, "live": e.code in OK}
    except Exception as e:
        return {**row, "status": 0, "live": False, "error": type(e).__name__}


def main(path):
    rows = json.load(open(path))
    with cf.ThreadPoolExecutor(max_workers=16) as ex:
        out = list(ex.map(probe, rows))
    for r in out:
        print(
            f"{'LIVE ' if r['live'] else 'drop '} {r['status']:<4} {r['id']:<28} {r['baseUrl']}",
            file=sys.stderr,
        )
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main(sys.argv[1])
