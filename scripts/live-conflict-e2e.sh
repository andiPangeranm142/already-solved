#!/usr/bin/env bash
# Live conflict-detection end-to-end check against real Meko - already-solved
# Proves two agents can disagree in shared memory and the desk asks
# which fix stands instead of silently taking the top score:
#   Raka resolves a fresh issue with fix A, Maya resolves the same issue
#   with a different fix B, a third ticket's search surfaces one
#   conflict group with both memories, picking B writes a
#   conflict-resolved step and drafts B's fix.
# Also regresses the old flow (seed ticket -> 5 matches, seed-01 top
# ~0.75, trace 3 steps) and /api/agents, and proves the relevance gate:
# an unrelated ticket searched while both disagreeing SSO memories are
# still in the datapack shows NO conflict panel (the false-positive
# fix, 6 Dec 2026), with both SSO memories verified present in its
# matches so the gate, not their absence, is what hid the panel.
# Cleans up after itself: deletes both resolution memories it created
# (verified gone by a re-list) and leaves the datapack as it found it.
# It also deletes the 5 test tickets and the session entries its
# resolves created from the Blobs ticket store, leaving the live queue
# and dashboard metrics as it found them (the store persists across
# deploys since 6 Dec 2026, so leftovers no longer evaporate like
# the old /tmp store). The dismiss path is covered by the mock suite
# (tests/conflicts.test.js) and is not exercised live here.
#
# Why bash + curl: Node fetch from this VM cannot reach Netlify or Meko
# (egress proxy / undici incompatibility, see README Honest limits);
# curl reaches both fine. The mock conflict flow is covered by
# tests/conflicts.test.js; this script is the live proof.
#
# Usage: MEKO_API_KEY=<key> ./scripts/live-conflict-e2e.sh [baseUrl]
#   The key is used ONLY for the cleanup delete calls to Meko, and is
#   never printed. MEKO_DATAPACK_ID defaults to the project datapack.
#   Ticket/session cleanup needs the Netlify CLI logged in (same binary
#   and login as deploy-netlify.sh); without it the script warns and
#   lists the blob keys to delete by hand.
# Prints ids, scores and the pass/fail verdict. Never prints the key.
set -u
BASE="${1:-https://already-solved.netlify.app}"
DATAPACK_ID="${MEKO_DATAPACK_ID:-c98ebdf5-cb4d-48e3-983f-1c247f223395}"
MARKER="CONFLICT-E2E-$(date +%s)"
ISSUE_TITLE="SSO login loops back to the sign-in page"
ISSUE_DESC_A="$MARKER After the company enabled SAML, users who sign in with SSO are sent back to the sign-in page in a loop. Clearing cookies does not help. Password login still works."
ISSUE_DESC_B="$MARKER SSO login keeps looping back to the sign-in page since SAML was enabled. Cookies cleared, still loops. Password sign-in works fine."
FIX_A="The SAML assertion consumer URL in the identity provider still pointed at the old callback. Updated the ACS URL to the new callback and re-tested SSO login."
FIX_B="Disable SAML SSO for now and switch everyone to password login until the identity provider is reconfigured. Re-enable SSO after the callback is fixed."
DIAGNOSIS_A="The identity provider posted the SAML response to the old callback URL, so the desk never saw a valid session and bounced the user back to sign-in."
DIAGNOSIS_B="The callback mismatch cannot be fixed from our side quickly, so SSO is paused until the identity provider is reconfigured."

fail() { echo "LIVE CONFLICT E2E FAILED: $1" >&2; exit 1; }

# The ticket store is a shared Blobs store (6 Dec 2026): tickets and
# session entries created here persist after the run, unlike the old
# /tmp store where they evaporated on instance recycle.
CLI="$HOME/.npm/_npx/da5c1b6ea715e8b4/node_modules/netlify-cli/bin/run.js"
STORE="already-solved-desk"

api() { # api METHOD PATH [BODY]
  local method="$1" path="$2" body="${3:-}"
  if [ -n "$body" ]; then
    curl -s -m 30 -w "\n%{http_code}" -X "$method" "$BASE$path" -H 'Content-Type: application/json' -d "$body"
  else
    curl -s -m 30 -w "\n%{http_code}" -X "$method" "$BASE$path"
  fi
}

# api_json METHOD PATH [BODY] -> prints body, fails unless HTTP 2xx
api_json() {
  local out code body
  out="$(api "$@")"
  code="$(printf '%s' "$out" | tail -n 1)"
  body="$(printf '%s' "$out" | sed '$d')"
  case "$code" in 2*) printf '%s' "$body" ;; *) fail "HTTP $code on $2: $(printf '%s' "$body" | head -c 400)" ;; esac
}

echo "Live conflict E2E against $BASE (marker $MARKER)"

HEALTH_BEFORE="$(api_json GET /api/health)"
echo "health before: $(printf '%s' "$HEALTH_BEFORE" | jq -c '{meko, datapack, memoryCount}')"
[ "$(printf '%s' "$HEALTH_BEFORE" | jq -r '.meko')" = "connected" ] || fail "Meko is not connected; aborting."
COUNT_BEFORE="$(printf '%s' "$HEALTH_BEFORE" | jq -r '.memoryCount')"
MEM_BEFORE="$(api_json GET '/api/memories?refresh=1')"
echo "memories before: total=$(printf '%s' "$MEM_BEFORE" | jq -r '.total') rawTotal=$(printf '%s' "$MEM_BEFORE" | jq -r '.rawTotal')"
METRICS_BEFORE="$(api_json GET /api/metrics)"
RESOLVED_BEFORE="$(printf '%s' "$METRICS_BEFORE" | jq -r '.totalResolved')"
# Session keys present before the run, so cleanup only deletes the ones
# this run created (each resolve appends one key; the keys are random
# and cannot be derived from ticket ids). Needs the Netlify CLI.
SESSIONS_BEFORE=""
if [ -f "$CLI" ]; then
  export XDG_CONFIG_HOME=/tmp/netlify-config NETLIFY_USE_LEGACY_AUTH_STORAGE=1
  SESSIONS_BEFORE="$(node "$CLI" blobs:list "$STORE" --prefix sessions/ 2>/dev/null | grep -o 'sessions/[^ |]*' || true)"
fi

# Regression: the old flow still works (seed ticket -> 5 matches,
# seed-01 top ~0.75, trace 3 steps).
REG_TICKET="$(api_json POST /api/tickets "$(jq -n \
  '{title: "Checkout button does nothing on Safari", agentId: "raka", customer: "Regression Check", channel: "email", description: "Customers on Safari click the checkout button and nothing happens. No error shown. Works fine in Chrome and Firefox."}')")"
REG_ID="$(printf '%s' "$REG_TICKET" | jq -r '.ticket.id')"
REG_SEARCH="$(api_json POST "/api/tickets/$REG_ID/search" '{}')"
REG_MATCHES="$(printf '%s' "$REG_SEARCH" | jq -r '.matches | length')"
REG_TOP_TITLE="$(printf '%s' "$REG_SEARCH" | jq -r '.matches[0].title // empty')"
REG_TOP_SCORE="$(printf '%s' "$REG_SEARCH" | jq -r '.matches[0].score // 0')"
REG_STEPS="$(printf '%s' "$REG_SEARCH" | jq -r '[.ticket.trace[].step] | join(",")')"
echo "regression: $REG_MATCHES matches, top='$REG_TOP_TITLE' score=$REG_TOP_SCORE, trace=$REG_STEPS"
[ "$REG_MATCHES" = "5" ] || fail "regression: expected 5 matches, got $REG_MATCHES."
case "$REG_TOP_TITLE" in *Checkout*button*) ;; *) fail "regression: top match is not the Safari checkout seed." ;; esac
awk -v s="$REG_TOP_SCORE" 'BEGIN { exit !(s >= 0.70 && s <= 0.85) }' \
  || fail "regression: top score $REG_TOP_SCORE is outside 0.70-0.85."
[ "$REG_STEPS" = "intake,conversation,memory-search" ] || fail "regression: trace steps are $REG_STEPS, expected intake,conversation,memory-search."
[ "$(printf '%s' "$REG_SEARCH" | jq -r '.conflicts | length')" = "0" ] || fail "regression: seed search must not surface a conflict."
echo "regression: old flow OK (5 matches, seed-01 top $REG_TOP_SCORE, trace 3 steps, no conflict)."

# Step 1: Raka opens the fresh issue and resolves it with fix A.
RAKA_TICKET="$(api_json POST /api/tickets "$(jq -n --arg t "$ISSUE_TITLE" --arg d "$ISSUE_DESC_A" \
  '{title: $t, agentId: "raka", customer: "Live Conflict Test", channel: "chat", description: $d}')")"
RAKA_ID="$(printf '%s' "$RAKA_TICKET" | jq -r '.ticket.id')"
RAKA_CONV="$(printf '%s' "$RAKA_TICKET" | jq -r '.ticket.conversationId')"
RAKA_RESOLVED="$(api_json POST "/api/tickets/$RAKA_ID/resolve" "$(jq -n --arg f "$FIX_A" --arg d "$DIAGNOSIS_A" \
  '{diagnosis: $d, fix: $f, verification: "Signed in with SSO twice; both logins landed on the dashboard.", outcome: "Resolved."}')")"
MEMORY_A="$(printf '%s' "$RAKA_RESOLVED" | jq -r '.ticket.resolution.memoryId')"
echo "Raka resolved. stored memory: $MEMORY_A agent=$(printf '%s' "$RAKA_RESOLVED" | jq -r '.ticket.resolution.agentName')"
[ -n "$MEMORY_A" ] && [ "$MEMORY_A" != "null" ] || fail "Raka resolve stored no memory."

# Step 2: Maya opens the same issue (reworded) and resolves it with
# a different fix B.
MAYA_TICKET="$(api_json POST /api/tickets "$(jq -n --arg t "$ISSUE_TITLE" --arg d "$ISSUE_DESC_B" \
  '{title: $t, agentId: "maya", customer: "Live Conflict Test 2", channel: "email", description: $d}')")"
MAYA_ID="$(printf '%s' "$MAYA_TICKET" | jq -r '.ticket.id')"
MAYA_CONV="$(printf '%s' "$MAYA_TICKET" | jq -r '.ticket.conversationId')"
MAYA_RESOLVED="$(api_json POST "/api/tickets/$MAYA_ID/resolve" "$(jq -n --arg f "$FIX_B" --arg d "$DIAGNOSIS_B" \
  '{diagnosis: $d, fix: $f, verification: "Password login confirmed working for the affected users; SSO stays off until the callback is fixed.", outcome: "Resolved."}')")"
MEMORY_B="$(printf '%s' "$MAYA_RESOLVED" | jq -r '.ticket.resolution.memoryId')"
echo "Maya resolved. stored memory: $MEMORY_B agent=$(printf '%s' "$MAYA_RESOLVED" | jq -r '.ticket.resolution.agentName')"
[ -n "$MEMORY_B" ] && [ "$MEMORY_B" != "null" ] || fail "Maya resolve stored no memory."
[ "$MEMORY_B" != "$MEMORY_A" ] || fail "Maya stored the same memory id as Raka."

# The stored memories carry the issue fingerprint in their metadata.
MEM_AFTER="$(api_json GET '/api/memories?refresh=1')"
for mid in "$MEMORY_A" "$MEMORY_B"; do
  printf '%s' "$MEM_AFTER" | jq -e --arg id "$mid" '.memories[] | select(.id == $id and (.metadata.issueTokens | length) > 0 and (.metadata.issueFingerprint | length) == 64)' >/dev/null \
    || fail "Stored memory $mid has no issueTokens/issueFingerprint in metadata."
done
echo "memories list: both stored memories carry issueTokens + issueFingerprint."

# Step 3: a third ticket searches. Poll until the conflict group with
# both memories appears (Meko indexing can lag a little).
THIRD_TICKET="$(api_json POST /api/tickets "$(jq -n --arg t "$ISSUE_TITLE" --arg d "$ISSUE_DESC_A" \
  '{title: $t, agentId: "maya", customer: "Live Conflict Test 3", channel: "chat", description: $d}')")"
THIRD_ID="$(printf '%s' "$THIRD_TICKET" | jq -r '.ticket.id')"
echo "third ticket: $THIRD_ID agent=$(printf '%s' "$THIRD_TICKET" | jq -r '.ticket.agentId')"
FOUND=""
GROUP_ID=""
for try in 1 2 3 4 5 6 7 8 9 10 11 12; do
  SEARCH="$(api_json POST "/api/tickets/$THIRD_ID/search" '{}')"
# NOTE: the count variable is GROUP_COUNT, not GROUPS. GROUPS is a
# reserved bash array (the user's group ids); assignments to it are
# silently ignored, so the log line always printed conflicts=0
# even when a group existed. (Root-caused 6 Dec 2026.)
  GROUP_COUNT="$(printf '%s' "$SEARCH" | jq -r '.conflicts | length')"
  GROUP_ID="$(printf '%s' "$SEARCH" | jq -r --arg a "$MEMORY_A" --arg b "$MEMORY_B" '.conflicts[] | select(.memberIds | contains([$a, $b])) | .id // empty')"
  echo "search try $try: conflicts=$GROUP_COUNT group=$GROUP_ID"
  if [ -n "$GROUP_ID" ]; then FOUND=1; break; fi
  sleep 10
done
[ -n "$FOUND" ] || fail "Third ticket's search did not surface a conflict group with both memories after 12 tries."
echo "conflict group found: $GROUP_ID (members $MEMORY_A + $MEMORY_B)"
printf '%s' "$SEARCH" | jq -e --arg id "$GROUP_ID" '.matches[] | select(.conflictId == $id)' >/dev/null \
  || fail "Matches do not carry the group conflictId."
echo "matches carry conflictId=$GROUP_ID."

# Step 4: pick fix B. The trace must record the choice and the draft
# must use B's fix.
RESOLVED="$(api_json POST "/api/tickets/$THIRD_ID/resolve-conflict" "$(jq -n --arg g "$GROUP_ID" --arg m "$MEMORY_B" \
  '{conflictId: $g, memoryId: $m}')")"
printf '%s' "$RESOLVED" | jq -e '.ticket.trace[] | select(.step == "conflict-resolved")' >/dev/null \
  || fail "Third ticket's trace has no conflict-resolved step."
RESOLVE_DETAIL="$(printf '%s' "$RESOLVED" | jq -r '.ticket.trace[] | select(.step == "conflict-resolved") | .detail')"
echo "trace conflict-resolved: $RESOLVE_DETAIL"
printf '%s' "$RESOLVED" | jq -r '.ticket.draftReply' | grep -q "Disable SAML SSO" \
  || fail "Third ticket's draft does not contain fix B."
echo "draft uses fix B (Disable SAML SSO)."
[ "$(printf '%s' "$RESOLVED" | jq -r '.ticket.appliedMemoryId')" = "$MEMORY_B" ] || fail "appliedMemoryId is not memory B."
[ "$(printf '%s' "$RESOLVED" | jq -r '.conflicts | length')" = "0" ] || fail "conflict group did not close after resolving it."
echo "conflict group closed on this ticket."

# Step 4b (relevance gate, the key false-positive assertion): an
# unrelated Safari-checkout ticket searched while BOTH SSO memories
# are still in the datapack must show NO conflict panel. Both SSO
# memories must be present in its matches, so the gate (not their
# absence) is what hid the panel.
UNRELATED_TICKET="$(api_json POST /api/tickets "$(jq -n \
  '{title: "Checkout button does nothing on Safari", agentId: "raka", customer: "Gate Check", channel: "email", description: "Customers on Safari click the checkout button and nothing happens. No error shown. Works fine in Chrome and Firefox."}')")"
UNRELATED_ID="$(printf '%s' "$UNRELATED_TICKET" | jq -r '.ticket.id')"
UNRELATED_SEARCH=""
for try in 1 2 3 4 5 6; do
  UNRELATED_SEARCH="$(api_json POST "/api/tickets/$UNRELATED_ID/search" '{}')"
  if printf '%s' "$UNRELATED_SEARCH" | jq -e --arg a "$MEMORY_A" --arg b "$MEMORY_B" '[.matches[].memoryId] | contains([$a, $b])' >/dev/null; then
    break
  fi
  echo "unrelated search try $try: SSO memories not both in matches yet, retrying..."
  sleep 10
done
printf '%s' "$UNRELATED_SEARCH" | jq -e --arg a "$MEMORY_A" --arg b "$MEMORY_B" '[.matches[].memoryId] | contains([$a, $b])' >/dev/null \
  || fail "Unrelated ticket's matches do not contain both SSO memories after 6 tries; cannot prove the gate hid the panel."
UNRELATED_TOP="$(printf '%s' "$UNRELATED_SEARCH" | jq -r '.matches[0].score // 0')"
UNRELATED_TOP_TITLE="$(printf '%s' "$UNRELATED_SEARCH" | jq -r '.matches[0].title // empty')"
UNRELATED_SSO="$(printf '%s' "$UNRELATED_SEARCH" | jq -r --arg a "$MEMORY_A" --arg b "$MEMORY_B" '[.matches[] | select(.memoryId == $a or .memoryId == $b) | .score] | join(",")')"
UNRELATED_CONFLICTS="$(printf '%s' "$UNRELATED_SEARCH" | jq -r '.conflicts | length')"
echo "unrelated ticket: top='$UNRELATED_TOP_TITLE' score=$UNRELATED_TOP, SSO memories score=$UNRELATED_SSO, conflicts=$UNRELATED_CONFLICTS"
case "$UNRELATED_TOP_TITLE" in *Checkout*button*) ;; *) fail "unrelated ticket top match is not the Safari checkout seed." ;; esac
awk -v s="$UNRELATED_TOP" 'BEGIN { exit !(s >= 0.70 && s <= 0.85) }' \
  || fail "unrelated ticket top score $UNRELATED_TOP is outside 0.70-0.85."
[ "$UNRELATED_CONFLICTS" = "0" ] || fail "relevance gate: unrelated ticket shows $UNRELATED_CONFLICTS conflict group(s) while both SSO memories are in the datapack."
printf '%s' "$UNRELATED_SEARCH" | jq -e '.ticket.trace[] | select(.step == "memory-search") | .detail | test("conflict") | not' >/dev/null \
  || fail "unrelated ticket trace mentions a conflict."
echo "relevance gate: unrelated ticket shows NO conflict panel (SSO memories present in matches at $UNRELATED_SSO, top seed $UNRELATED_TOP)."

# Step 5: both agents are listed by the API.
AGENTS="$(api_json GET /api/agents)"
echo "agents: $(printf '%s' "$AGENTS" | jq -c '[.agents[].id]')"
printf '%s' "$AGENTS" | jq -e '.agents | map(.id) | contains(["raka", "maya"])' >/dev/null \
  || fail "GET /api/agents does not list both agents."

# Cleanup: delete both test memories via the Meko MCP API (curl,
# because Node fetch from this VM cannot reach Meko), then verify
# they are gone and the datapack is back to its starting count.
if [ -z "${MEKO_API_KEY:-}" ]; then
  echo "cleanup: MEKO_API_KEY not set, test memories $MEMORY_A and $MEMORY_B left in place - delete them manually."
  exit 1
fi
MCP="https://mcp.mekodata.ai/mcp"
mcp_call() { # mcp_call METHOD BODY -> SSE data lines only
  curl -s -m 30 -X POST "$MCP" \
    -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
    -H "Authorization: Bearer $MEKO_API_KEY" -d "$2" | grep '^data:' | sed 's/^data: //'
}
INIT_REQ="$(jq -n '{jsonrpc: "2.0", id: 1, method: "initialize", params: {protocolVersion: "2024-11-05", capabilities: {}, clientInfo: {name: "already-solved", version: "0.1.0"}}}')"
mcp_call POST "$INIT_REQ" >/dev/null
delete_memory() { # delete_memory MEMORY_ID CONVERSATION_ID
  local req out
  req="$(jq -n --arg mid "$1" --arg cid "$2" --arg dp "$DATAPACK_ID" \
    '{jsonrpc: "2.0", id: 2, method: "tools/call", params: {name: "memory_delete_by_id", arguments: {memory_id: $mid, conversation_id: $cid, agent_id: "already-solved:web", datapack_id: $dp}}}')"
  out="$(mcp_call POST "$req")"
  echo "cleanup: delete $1 returned: $(printf '%s' "$out" | head -c 200)"
}
delete_memory "$MEMORY_A" "$RAKA_CONV"
delete_memory "$MEMORY_B" "$MAYA_CONV"
sleep 5
MEM_CLEAN="$(api_json GET '/api/memories?refresh=1')"
for mid in "$MEMORY_A" "$MEMORY_B"; do
  if printf '%s' "$MEM_CLEAN" | jq -e --arg id "$mid" '.memories[] | select(.id == $id)' >/dev/null; then
    fail "test memory $mid still listed after delete."
  fi
done
HEALTH_AFTER="$(api_json GET /api/health)"
COUNT_AFTER="$(printf '%s' "$HEALTH_AFTER" | jq -r '.memoryCount')"
echo "cleanup: both test memories verified deleted. memoryCount before=$COUNT_BEFORE after=$COUNT_AFTER"
[ "$COUNT_AFTER" = "$COUNT_BEFORE" ] || echo "WARNING: memoryCount changed ($COUNT_BEFORE -> $COUNT_AFTER); check the datapack for leftovers."

# Tickets and sessions: delete the 5 test tickets and any session
# entries this run created (the two resolves append one each), so the
# live queue and dashboard metrics are exactly as before.
if [ -f "$CLI" ]; then
  export XDG_CONFIG_HOME=/tmp/netlify-config NETLIFY_USE_LEGACY_AUTH_STORAGE=1
  for id in "$REG_ID" "$RAKA_ID" "$MAYA_ID" "$THIRD_ID" "$UNRELATED_ID"; do
    if node "$CLI" blobs:delete "$STORE" "tickets/$id.json" >/dev/null 2>&1; then
      echo "cleanup: deleted tickets/$id.json"
    else
      echo "cleanup: WARNING: could not delete tickets/$id.json - delete it by hand: netlify blobs:delete $STORE tickets/$id.json" >&2
    fi
  done
  SESSIONS_AFTER="$(node "$CLI" blobs:list "$STORE" --prefix sessions/ 2>/dev/null | grep -o 'sessions/[^ |]*' || true)"
  for key in $SESSIONS_AFTER; do
    if ! printf '%s\n' "$SESSIONS_BEFORE" | grep -qx "$key"; then
      if node "$CLI" blobs:delete "$STORE" "$key" >/dev/null 2>&1; then
        echo "cleanup: deleted $key"
      else
        echo "cleanup: WARNING: could not delete $key" >&2
      fi
    fi
  done
  QUEUE_AFTER="$(api_json GET /api/tickets)"
  for id in "$REG_ID" "$RAKA_ID" "$MAYA_ID" "$THIRD_ID" "$UNRELATED_ID"; do
    printf '%s' "$QUEUE_AFTER" | jq -e --arg id "$id" '.tickets[] | select(.id == $id)' >/dev/null && fail "test ticket $id still listed after cleanup."
  done
  METRICS_AFTER="$(api_json GET /api/metrics)"
  RESOLVED_AFTER="$(printf '%s' "$METRICS_AFTER" | jq -r '.totalResolved')"
  [ "$RESOLVED_AFTER" = "$RESOLVED_BEFORE" ] || echo "WARNING: totalResolved changed ($RESOLVED_BEFORE -> $RESOLVED_AFTER); check the Blobs sessions for leftovers."
  echo "cleanup: test tickets and sessions removed; queue and metrics back to before."
else
  echo "cleanup: WARNING: Netlify CLI not found at $CLI - test tickets left in the live queue; delete by hand: netlify blobs:delete $STORE tickets/<id>.json for $REG_ID $RAKA_ID $MAYA_ID $THIRD_ID $UNRELATED_ID" >&2
fi
echo "LIVE CONFLICT E2E: PASS"
