#!/bin/bash
# probe.sh <label> <method> <url> [extra curl args...]
LABEL="$1"; METHOD="$2"; URL="$3"; shift 3
BODY=$(mktemp)
RES=$(curl -sS -X "$METHOD" -o "$BODY" -D /tmp/hdr.$$ \
  -w "%{http_code}|%{time_total}|%{size_download}|%{content_type}" \
  --max-time 25 --compressed -A "Mozilla/5.0 (X11; Linux x86_64) research-probe/1.0" "$@" "$URL" 2>/tmp/err.$$)
CODE=$(echo "$RES" | cut -d'|' -f1)
TIME=$(echo "$RES" | cut -d'|' -f2)
SIZE=$(echo "$RES" | cut -d'|' -f3)
CT=$(echo "$RES" | cut -d'|' -f4)
ERR=$(head -c 150 /tmp/err.$$ | tr '\n' ' ')
# snippet: strip newlines/tabs, take first 120 chars
SNIP=$(head -c 4000 "$BODY" | tr '\n\r\t' '   ' | tr -s ' ' | tr -d '|' | sed 's/`/'"'"'/g' | cut -c1-120)
CF=""
grep -qi "cloudflare" /tmp/hdr.$$ && CF="cf-hdr"
grep -qi "^server: cloudflare" /tmp/hdr.$$ && CF="Cloudflare"
[ -z "$SNIP" ] && SNIP="(empty body)"
echo "| $LABEL | $METHOD | $CODE | ${TIME}s | ${SIZE}B | $CT | $SNIP | $ERR" >> live-probe.md
echo "RESULT $LABEL -> $CODE ${TIME}s ${SIZE}B :: ${SNIP:0:90}"
rm -f "$BODY" /tmp/hdr.$$ /tmp/err.$$
