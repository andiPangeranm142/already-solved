#!/usr/bin/env bash
# Live ticket-store concurrency check — already-solved
# Proves the shared Blobs ticket store fixed the /tmp bug: 20 concurrent
# GET /api/tickets must all return the same queue. (On /tmp, 20 concurrent
# reads returned 1 ticket on 14 calls and 19 on 6.)
# Creates 5 throwaway tickets, checks, then deletes their blob keys with
# the Netlify CLI so the live demo queue is clean again. Needs: curl, jq,
# and the Netlify CLI logged in (same binary/env as deploy-netlify.sh).
# Usage: ./scripts/live-ticket-concurrency.sh [baseUrl]
#   (default https://already-solved.netlify.app)
# Exits non-zero unless all 20 reads agree exactly.
set -u
BASE="${1:-https://already-solved.netlify.app}"
CLI="$HOME/.npm/_npx/da5c1b6ea715e8b4/node_modules/netlify-cli/bin/run.js"
STORE="already-solved-desk"
MARKER="Live Concurrency Test $(date +%s)"
TMPDIR="$(mktemp -d)"
trap 'rm -rf "$TMPDIR"' EXIT

fail() { echo "CONCURRENCY CHECK FAILED: $1" >&2; exit 1; }

echo "concurrency check against $BASE (marker: $MARKER)"

# 1. Create 5 tickets (sequential creates; the race under test is reads).
IDS=""
for i in 1 2 3 4 5; do
  body="$(curl -s -m 20 -X POST "$BASE/api/tickets" -H 'Content-Type: application/json' \
    -d "{\"title\":\"$MARKER #$i\",\"agentId\":\"raka\",\"customer\":\"Concurrency Check\",\"channel\":\"chat\",\"description\":\"Ticket $i created to prove concurrent reads agree.\"}")"
  id="$(printf '%s' "$body" | jq -r '.ticket.id // empty')"
  [ -n "$id" ] || fail "create ticket $i failed: $(printf '%s' "$body" | head -c 300)"
  IDS="$IDS $id"
  echo "  created $id"
done

# 2. Twenty concurrent reads. Each writes its sorted ticket-id list to a file.
for n in $(seq 1 20); do
  (
    curl -s -m 30 "$BASE/api/tickets" \
      | jq -r '.tickets | map(.id) | sort | join(",")' > "$TMPDIR/read-$n.txt" \
      || echo "CURL-FAILED" > "$TMPDIR/read-$n.txt"
  ) &
done
wait

# 3. All 20 reads must return the same id set, containing the 5 new ids.
FIRST="$(cat "$TMPDIR/read-1.txt")"
[ -n "$FIRST" ] && [ "$FIRST" != "CURL-FAILED" ] || fail "read 1 failed"
COUNT="$(printf '%s' "$FIRST" | awk -F, '{print NF}')"
for n in $(seq 1 20); do
  got="$(cat "$TMPDIR/read-$n.txt")"
  [ "$got" = "$FIRST" ] || fail "read $n disagrees: got [$got] want [$FIRST]"
done
for id in $IDS; do
  printf '%s' "$FIRST" | grep -q "$id" || fail "created ticket $id missing from reads"
done
echo "  20/20 concurrent reads agree: $COUNT tickets, ids identical (includes all 5 new tickets)"

# 4. Cleanup: delete the 5 test tickets from the Blobs store so the live
# demo queue is clean again. (No delete endpoint exists by design.)
echo "cleanup: deleting the 5 test tickets from Blobs store $STORE..."
[ -f "$CLI" ] || fail "Netlify CLI binary not found at $CLI (cannot clean up)"
export XDG_CONFIG_HOME=/tmp/netlify-config NETLIFY_USE_LEGACY_AUTH_STORAGE=1
for id in $IDS; do
  if node "$CLI" blobs:delete "$STORE" "tickets/$id.json" >/dev/null 2>&1; then
    echo "  deleted tickets/$id.json"
  else
    echo "  WARNING: could not delete tickets/$id.json via CLI - delete it by hand: netlify blobs:delete $STORE tickets/$id.json" >&2
  fi
done

# 5. Confirm the queue no longer contains them.
AFTER="$(curl -s -m 20 "$BASE/api/tickets" | jq -r '.tickets | map(.id) | join(",")')"
for id in $IDS; do
  printf '%s' "$AFTER" | grep -q "$id" && fail "test ticket $id still listed after cleanup"
done
echo "CONCURRENCY CHECK PASS: 20/20 reads identical ($COUNT tickets), 5 test tickets created and deleted"
