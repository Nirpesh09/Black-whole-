#!/usr/bin/env python3
"""Generate ProviderDef entries for src/lib/providers.catalog.ts from the same
verified research rows used for the free-API catalog.

Only rows that are genuinely usable by this app are turned into providers:
  - category "llm"            (the model picker only offers chat models)
  - openaiCompatible is true  (the app speaks /chat/completions to it)
  - a real https baseUrl
Everything else stays in the free-API catalog as reference data.

Usage: gen_providers.py rows1.json [rows2.json ...]
"""
import json
import re
import sys

CATALOG = "src/lib/providers.catalog.ts"


def ts(s: str) -> str:
    return '"' + str(s).replace("\\", "\\\\").replace('"', '\\"').replace("\n", " ") + '"'


def main(paths):
    src = open(CATALOG).read()
    existing = set(re.findall(r'id:\s*"([a-z0-9_-]+)"', src))

    out, skipped = [], 0
    for path in paths:
        for r in json.load(open(path)):
            rid = str(r.get("id", "")).strip().lower()
            if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{1,40}", rid) or rid in existing:
                skipped += 1
                continue
            if r.get("category") != "llm" or r.get("openaiCompatible") is not True:
                skipped += 1
                continue
            base = str(r.get("baseUrl", "")).strip()
            if not base.startswith("https://"):
                skipped += 1
                continue
            existing.add(rid)
            lines = [
                "  {",
                f"    id: {ts(rid)},",
                f"    name: {ts(r['name'])},",
                '    format: "openai",',
                f"    baseUrl: {ts(base.rstrip('/'))},",
                f"    keyPlaceholder: {ts(r.get('keyPlaceholder') or 'API key')},",
                f"    dashboard: {ts(r.get('signup') or r.get('source'))},",
                f"    getKeyUrl: {ts(r.get('signup') or r.get('source'))},",
            ]
            if r.get("card") == "no":
                lines.append("    freeTier: true,")
            if r.get("note"):
                lines.append(f"    help: {ts(r['note'])},")
            lines.append("  },")
            out.append("\n".join(lines))

    if not out:
        print(json.dumps({"added": 0, "skipped": skipped}))
        return

    marker = "\n  {\n    id: \"custom\","
    assert marker in src, "custom-provider anchor not found"
    src = src.replace(
        marker,
        "\n  // ---- additional OpenAI-compatible providers (verified against each\n"
        "  // provider's own docs; only ones that speak /chat/completions) ----\n"
        + "\n".join(out)
        + marker,
        1,
    )
    open(CATALOG, "w").write(src)
    print(json.dumps({"added": len(out), "skipped": skipped}))


if __name__ == "__main__":
    main(sys.argv[1:])
