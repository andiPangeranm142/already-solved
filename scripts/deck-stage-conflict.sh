#!/usr/bin/env bash
# Stage a REAL conflict on the live demo for the deck screenshot, via
# sequential curl (no browser). Raka resolves a fresh SSO issue with fix A,
# Maya resolves the same issue with fix B, a third ticket's search surfaces
# the one conflict group. Stops BEFORE resolving the conflict: the panel
# must stay open for the screenshot script (scripts/deck-shoot-conflict.js).
#
# Why curl, not the browser: the live demo runs on Netlify Functions with a
# per-instance /tmp ticket store, and concurrent requests split across
# warm instances with divergent stores (proven 6 Dec 2026: 20 concurrent
# GET /api/tickets returned 1 ticket on 14 calls and 19 on 6). Sequential
# curl from one client stays on one instance (live-conflict-e2e.sh passed
# 3x this way). The browser UI fires concurrent requests, so it can hit a
# "ticket does not exist" on resolve; curl staging avoids that entirely.
#
# Usage: ./scripts/deck-stage-conflict.sh [baseUrl]
# Writes docs/screenshots/conflict-ids.json (memory ids, ticket id, group
# id, marker). The memories are deleted afterwards by scripts/deck-cleanup.sh.
# Exits non-zero if the group does not form.
set -u
BASE="${1:-https://already-solved.netlify.app}"
OUT="$(dirname "$0")/../docs/screenshots/conflict-ids.json"
MARKER="DECK-SHOT-$(date +%s)"
ISSUE_TITLE="SSO login loops back to the sign-in page"
ISSUE_DESC_A="$MARKER After the company enabled SAML, users who sign in with SSO are sent back to the sign-in page in a loop. Clearing cookies does not help. Password login still works."
ISSUE_DESC_B="$MARKER SSO login keeps looping back to the sign-in page since SAML was enabled. Cookies cleared, still loops. Password sign-in works fine."
FIX_A="The SAML assertion consumer URL in the identity provider still pointed at the old callback. Updated the ACS URL to the new callback and re-tested SSO login."
FIX_B="Disable SAML SSO for now and switch everyone to password login until the identity provider is reconfigured. Re-enable SSO after the callback is fixed."
DIAGNOSIS_A="The identity provider posted the SAML response to the old callback URL, so the desk never saw a valid session and bounced the user back to sign-in."
DIAGNOSIS_B="The callback mismatch cannot be fixed from our side quickly, so SSO is paused until the identity provider is reconfigured."

fail() { echo "DECK STAGE FAILED: $1" >&2; exit 1; }

api() { # api METHOD PATH [BODY]
  local method="$1" path="$2" body="${3:-}"
  if [ -n "$body" ]; then curl -s -m 30 -w "\n%{http_code}" -X "$method" "$BASE$path" -H 'Content-Type: application/json' -d "$body";
  else curl -s -m 30 -w "\n%{http_code}" -X "$method" "$BASE$path"; fi
}
api_json() {
  local out code body
  out="$(api "$@")"
  code="$(printf '%s' "$out" | tail -n 1)"
  body="$(printf '%s' "$out" | sed '$d')"
  case "$code" in 2*) printf '%s' "$body" ;; *) fail "HTTP $code on $2: $(printf '%s' "$body" | head -c 300)" ;; esac
}

echo "Staging conflict on $BASE (marker $MARKER)"
HEALTH="$(api_json GET /api/health)"
echo "health: $(printf '%s' "$HEALTH" | jq -c '{meko, memoryCount}')"

# Raka resolves with fix A.
RAKA_TICKET="$(api_json POST /api/tickets "$(jq -n --arg t "$ISSUE_TITLE" --arg d "$ISSUE_DESC_A" \
  '{title: $t, agentId: "raka", customer: "Live Conflict Test", channel: "chat", description: $d}')")"
RAKA_ID="$(printf '%s' "$RAKA_TICKET" | jq -r '.ticket.id')"
RAKA_CONV="$(printf '%s' "$RAKA_TICKET" | jq -r '.ticket.conversationId')"
RAKA_RESOLVED="$(api_json POST "/api/tickets/$RAKA_ID/resolve" "$(jq -n --arg f "$FIX_A" --arg d "$DIAGNOSIS_A" \
  '{diagnosis: $d, fix: $f, verification: "Signed in with SSO twice; both logins landed on the dashboard.", outcome: "Resolved."}')")"
MEMORY_A="$(printf '%s' "$RAKA_RESOLVED" | jq -r '.ticket.resolution.memoryId')"
[ -n "$MEMORY_A" ] && [ "$MEMORY_A" != "null" ] || fail "Raka resolve stored no memory."
echo "Raka stored fix A: $MEMORY_A"

# Maya resolves the same issue with fix B.
MAYA_TICKET="$(api_json POST /api/tickets "$(jq -n --arg t "$ISSUE_TITLE" --arg d "$ISSUE_DESC_B" \
  '{title: $t, agentId: "maya", customer: "Live Conflict Test 2", channel: "email", description: $d}')")"
MAYA_ID="$(printf '%s' "$MAYA_TICKET" | jq -r '.ticket.id')"
MAYA_CONV="$(printf '%s' "$MAYA_TICKET" | jq -r '.ticket.conversationId')"
MAYA_RESOLVED="$(api_json POST "/api/tickets/$MAYA_ID/resolve" "$(jq -n --arg f "$FIX_B" --arg d "$DIAGNOSIS_B" \
  '{diagnosis: $d, fix: $f, verification: "Password login confirmed working for the affected users; SSO stays off until the callback is fixed.", outcome: "Resolved."}')")"
MEMORY_B="$(printf '%s' "$MAYA_RESOLVED" | jq -r '.ticket.resolution.memoryId')"
[ -n "$MEMORY_B" ] && [ "$MEMORY_B" != "null" ] || fail "Maya resolve stored no memory."
[ "$MEMORY_B" != "$MEMORY_A" ] || fail "Maya stored the same memory id as Raka."
echo "Maya stored fix B: $MEMORY_B"

# Sanity: the two stored fixes must differ (a leftover resolve form once
# stored Raka's fix twice, so no group formed — 6 Dec 2026).
MEM_AFTER="$(api_json GET '/api/memories?refresh=1')"
FIX_A_STORED="$(printf '%s' "$MEM_AFTER" | jq -r --arg id "$MEMORY_A" '.memories[] | select(.id == $id) | .text' | grep 'Fix applied:' | head -1)"
FIX_B_STORED="$(printf '%s' "$MEM_AFTER" | jq -r --arg id "$MEMORY_B" '.memories[] | select(.id == $id) | .text' | grep 'Fix applied:' | head -1)"
[ "$FIX_A_STORED" != "$FIX_B_STORED" ] || fail "Both memories stored the same fix text; aborting before the screenshot."
echo "stored fixes differ, as required."

# Third ticket (Maya): poll its search until the group with both appears.
THIRD_TICKET="$(api_json POST /api/tickets "$(jq -n --arg t "$ISSUE_TITLE" --arg d "$ISSUE_DESC_A" \
  '{title: $t, agentId: "maya", customer: "Live Conflict Test 3", channel: "chat", description: $d}')")"
THIRD_ID="$(printf '%s' "$THIRD_TICKET" | jq -r '.ticket.id')"
THIRD_CONV="$(printf '%s' "$THIRD_TICKET" | jq -r '.ticket.conversationId')"
echo "third ticket: $THIRD_ID"
FOUND=""; GROUP_ID=""; SEARCH=""
for try in 1 2 3 4 5 6 7 8 9 10 11 12; do
  SEARCH="$(api_json POST "/api/tickets/$THIRD_ID/search" '{}')"
  GROUP_COUNT="$(printf '%s' "$SEARCH" | jq -r '.conflicts | length')"
  GROUP_ID="$(printf '%s' "$SEARCH" | jq -r --arg a "$MEMORY_A" --arg b "$MEMORY_B" '.conflicts[] | select(.memberIds | contains([$a, $b])) | .id // empty')"
  echo "search try $try: conflicts=$GROUP_COUNT group=$GROUP_ID"
  if [ -n "$GROUP_ID" ]; then FOUND=1; break; fi
  sleep 10
done
[ -n "$FOUND" ] || fail "Third ticket's search did not surface a conflict group with both memories after 12 tries."
echo "conflict group: $GROUP_ID (members $MEMORY_A + $MEMORY_B)"
printf '%s' "$SEARCH" | jq -e --arg id "$GROUP_ID" '.matches[] | select(.conflictId == $id)' >/dev/null \
  || fail "Matches do not carry the group conflictId."
echo "matches carry conflictId=$GROUP_ID."

jq -n --arg marker "$MARKER" --arg a "$MEMORY_A" --arg ac "$RAKA_CONV" \
  --arg b "$MEMORY_B" --arg bc "$MAYA_CONV" --arg t "$THIRD_ID" --arg tc "$THIRD_CONV" --arg g "$GROUP_ID" \
  '{marker: $marker, memoryA: {id: $a, conversationId: $ac}, memoryB: {id: $b, conversationId: $bc}, thirdTicket: {id: $t, conversationId: $tc}, groupId: $g}' > "$OUT"
echo "ids written to $OUT"
echo "DECK STAGE: PASS (panel open on third ticket $THIRD_ID, group $GROUP_ID)"
