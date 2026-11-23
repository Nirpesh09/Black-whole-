#!/bin/sh
# Black Whole — one-click CLI connect.
#   curl -fsSL https://blackwhole.online/cli/connect.sh | sh -s -- <CODE> [codex|antigravity|cortex]
# Reads the credential your CLI already stores. Nothing is typed or pasted.
set -eu
CODE="${1:-}"; CLI="${2:-}"
if [ -z "$CODE" ]; then
  echo "Missing pairing code. Open the Black Whole CLI panel and click Connect again."; exit 1
fi

detect() {
  case "$1" in
    codex) for f in "$HOME/.codex/auth.json" "$HOME/.config/codex/auth.json"; do [ -f "$f" ] && echo "$f" && return; done ;;
    antigravity) for f in "$HOME/.antigravity/token.json" "$HOME/.antigravity/auth.json" \
      "$HOME/.config/antigravity/token.json" "$HOME/.config/antigravity/auth.json"; do
        [ -f "$f" ] && echo "$f" && return; done ;;
    cortex) for f in "$HOME/.cortex/auth.json" "$HOME/.snowflake/cortex.json" \
      "$HOME/.config/cortex/auth.json"; do [ -f "$f" ] && echo "$f" && return; done ;;
  esac
}

if [ -z "$CLI" ]; then
  for c in codex antigravity cortex; do [ -n "$(detect "$c")" ] && CLI="$c" && break; done
fi
[ -n "$CLI" ] || { echo "No CLI credential found. Sign in with the CLI once, then re-run."; exit 1; }

case "$CLI" in
  antigravity) ENVV="${ANTIGRAVITY_TOKEN:-}" ;;
  cortex) ENVV="${CORTEX_TOKEN:-}" ;;
  *) ENVV="" ;;
esac

if [ -n "$ENVV" ]; then TOKEN="$ENVV"; else
  FILE="$(detect "$CLI")"
  [ -n "$FILE" ] || { echo "Could not find the $CLI credential file. Sign in with the CLI once, then re-run."; exit 1; }
  TOKEN="$(cat "$FILE")"
fi

API="${BW_API:-https://blackwhole.online}"
RESP="$(printf '%s' "$TOKEN" | python3 -c 'import json,sys; print(json.dumps({"code":sys.argv[1],"cli":sys.argv[2],"token":sys.stdin.read()}))' "$CODE" "$CLI" \
  | curl -fsS -X POST "$API/api/cli/pair" -H 'Content-Type: application/json' --data-binary @- 2>/dev/null || true)"

case "$RESP" in
  *'"ok":true'*) echo "Connected $CLI. You can close this terminal and refresh Black Whole." ;;
  *) echo "Connect failed: ${RESP:-no response}"; exit 1 ;;
esac
