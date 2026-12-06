#!/usr/bin/env bash
# Warm the already-solved demo cache after a deploy - already-solved
# Calls /api/health, then forces a live /api/memories read (?refresh=1)
# so the first visitor never takes the cold Meko hit, then a plain cached
# read to confirm the list answers. Prints timings for each call.
# (A "cached" read can still be slow if it lands on a fresh function
# instance, in which case it fetches live once and warms that instance
# too - the timing is reported, not failed on.)
# Exits non-zero if health is not ok or the memories list cannot be read.
# Usage: ./scripts/warmup.sh [baseUrl]
#   (default https://already-solved.netlify.app)
set -u
BASE="${1:-https://already-solved.netlify.app}"

fail() { echo "WARMUP FAILED: $1" >&2; exit 1; }

# get_json PATH [TRIES] -> sets BODY, HTTP_CODE and TIME_TOTAL globals.
# (No command substitution: assignments inside $(...) would be lost
# to the subshell, which broke the warmup under `set -u` on 6 Dec 2026.)
get_json() {
  local path="$1" tries="${2:-3}" i=1 out code body
  while [ "$i" -le "$tries" ]; do
    out="$(curl -s -m 30 -w "\n%{http_code} %{time_total}" "$BASE$path" || true)"
    code="$(printf '%s' "$out" | tail -n 1 | cut -d' ' -f1)"
    TIME_TOTAL="$(printf '%s' "$out" | tail -n 1 | cut -d' ' -f2)"
    body="$(printf '%s' "$out" | sed '$d')"
    if [ "$code" = "200" ]; then
      HTTP_CODE="$code"
      BODY="$body"
      return 0
    fi
    echo "  try $i: HTTP $code, retrying in 5s..."
    sleep 5
    i=$((i + 1))
  done
  HTTP_CODE="${code:-000}"
  return 1
}

echo "warmup: GET $BASE/api/health"
get_json /api/health || fail "health HTTP $HTTP_CODE"
HEALTH="$BODY"
echo "  health ${TIME_TOTAL}s: $(printf '%s' "$HEALTH" | jq -c '{status, meko, memoryCount}')"
[ "$(printf '%s' "$HEALTH" | jq -r '.status')" = "ok" ] || fail "health status is not ok"
[ "$(printf '%s' "$HEALTH" | jq -r '.meko')" = "connected" ] || fail "Meko is not connected"

echo "warmup: GET $BASE/api/memories?refresh=1 (live fetch, warms the cache)"
get_json '/api/memories?refresh=1' || fail "memories refresh HTTP $HTTP_CODE"
MEM="$BODY"
echo "  memories refresh ${TIME_TOTAL}s: $(printf '%s' "$MEM" | jq -c '{total, rawTotal, stale}')"
[ "$(printf '%s' "$MEM" | jq -r '.total')" != "null" ] || fail "memories list has no total"

echo "warmup: GET $BASE/api/memories (cached read)"
get_json /api/memories || fail "memories HTTP $HTTP_CODE"
MEM2="$BODY"
echo "  memories cached ${TIME_TOTAL}s: $(printf '%s' "$MEM2" | jq -c '{total, stale}')"
[ "$(printf '%s' "$MEM2" | jq -r '.total')" != "null" ] || fail "cached memories list has no total"

echo "WARMUP OK: $BASE (health ok, Meko connected, memories total=$(printf '%s' "$MEM2" | jq -r '.total'))"
