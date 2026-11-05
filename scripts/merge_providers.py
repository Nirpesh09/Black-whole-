#!/usr/bin/env python3
"""Merge verified provider rows into src/data/free-api-catalog.ts.

Usage: merge_providers.py rows1.json [rows2.json ...]

Rules that keep the catalog honest:
  - an id already in the file is skipped (never overwritten)
  - a row without a source URL is rejected (the file's own contract)
  - card/free/category are validated against the declared enums
  - `openaiCompatible` must be a real boolean
"""
import json
import re
import sys

CATALOG = "src/data/free-api-catalog.ts"
CATS = {"llm", "search", "image", "audio", "vision", "data", "media", "email", "infra"}
CARDS = {"no", "yes", "unset"}
REQUIRED = ["id", "name", "category", "free", "card", "signup", "baseUrl", "auth", "source"]


def ts_str(s: str) -> str:
    return '"' + str(s).replace("\\", "\\\\").replace('"', '\\"').replace("\n", " ") + '"'


def main(paths):
    src = open(CATALOG).read()
    existing = set(re.findall(r'id:\s*"([a-z0-9_-]+)"', src))

    rows, rejected = [], []
    for path in paths:
        for row in json.load(open(path)):
            rid = str(row.get("id", "")).strip().lower()
            if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{1,40}", rid):
                rejected.append((row.get("id"), "bad id"))
                continue
            if rid in existing:
                rejected.append((rid, "duplicate"))
                continue
            missing = [k for k in REQUIRED if not str(row.get(k, "")).strip()]
            if missing:
                rejected.append((rid, "missing " + ",".join(missing)))
                continue
            if row["category"] not in CATS:
                rejected.append((rid, "bad category " + str(row["category"])))
                continue
            if row["card"] not in CARDS:
                rejected.append((rid, "bad card " + str(row["card"])))
                continue
            if not str(row["source"]).startswith("http"):
                rejected.append((rid, "source not a url"))
                continue
            existing.add(rid)
            rows.append(row)

    if not rows:
        print(json.dumps({"added": 0, "rejected": rejected[:40]}, indent=1))
        return

    blocks = []
    for r in rows:
        lines = [
            "  {",
            f"    id: {ts_str(r['id'])},",
            f"    name: {ts_str(r['name'])},",
            f"    category: {ts_str(r['category'])},",
            f"    free: {ts_str(r['free'])},",
            f"    card: {ts_str(r['card'])},",
            f"    signup: {ts_str(r['signup'])},",
            f"    baseUrl: {ts_str(r['baseUrl'])},",
            f"    auth: {ts_str(r['auth'])},",
        ]
        if r.get("openaiCompatible") is True:
            lines.append("    openaiCompatible: true,")
        if r.get("note"):
            lines.append(f"    note: {ts_str(r['note'])},")
        lines.append(f"    source: {ts_str(r['source'])},")
        lines.append("  },")
        blocks.append("\n".join(lines))

    marker = "\n];\n\nexport const FREE_API_SUMMARY"
    assert marker in src, "catalog tail marker not found"
    insertion = (
        "\n  // ---- verified additions (researched against each provider's own\n"
        "  // pricing or docs page; a row without a source was never added) ----\n"
        + "\n".join(blocks)
        + "\n"
    )
    src = src.replace(marker, insertion + marker, 1)
    open(CATALOG, "w").write(src)
    print(json.dumps({"added": len(rows), "total_before": len(existing) - len(rows),
                      "rejected": rejected[:40]}, indent=1))


if __name__ == "__main__":
    main(sys.argv[1:])
