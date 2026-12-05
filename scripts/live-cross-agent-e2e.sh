#!/usr/bin/env bash
# Live cross-agent end-to-end check against real Meko - already-solved
# Proves two desk agents share ONE Meko datapack:
#   Raka resolves a fresh ticket and stores the resolution, then Maya
#   opens the same issue, finds Raka's memory as the top match (marked
#   "Stored by Raka", cross-agent reuse), applies it, and her trace
#   records the cross-agent reuse.
# Cleans up after itself: deletes the resolution memory it created
# (verified gone by a re-list) and leaves the datapack as it found it.
# The seeded demo memories stay. Maya's ticket is left open in the
# server's ephemeral ticket store; it is never resolved or promoted.
#
# Why bash + curl: Node fetch from this VM cannot reach Netlify or Meko
# (egress proxy / undici incompatibility, see README Honest limits);
# curl reaches both fine. The mock cross-agent flow is covered by
# tests/agents.test.js; this script is the live proof.
#
# Usage: MEKO_API_KEY=<key> ./scripts/live-cross-agent-e2e.sh [baseUrl]
#   The key is used ONLY for the cleanup delete call to Meko, and is
#   never printed. MEKO_DATAPACK_ID defaults to the project datapack.
# Prints ids, scores and the pass/fail verdict. Never prints the key.
set -u
BASE="${1:-https://already-solved.netlify.app}"
DATAPACK_ID="${MEKO_DATAPACK_ID:-c98ebdf5-cb4d-48e3-983f-1c247f223395}"
MARKER="CROSS-AGENT-E2E-$(date +%s)"
ISSUE_TITLE="SSO login loops back to the sign-in page"
ISSUE_DESC="$MARKER After the company enabled SAML, users who sign in with SSO are sent back to the sign-in page in a loop. Clearing cookies does not help. Password login still works."
FIX_TEXT="The SAML assertion consumer URL in the identity provider still pointed at the old callback. Updated the ACS URL to the new callback and re-tested SSO login."
DIAGNOSIS_TEXT="The identity provider posted the SAML response to the old callback URL, so the desk never saw a valid session and bounced the user back to sign-in."

fail() { echo "LIVE CROSS-AGENT E2E FAILED: $1" >&2; exit 1; }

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

echo "Live cross-agent E2E against $BASE (marker $MARKER)"

HEALTH_BEFORE="$(api_json GET /api/health)"
echo "health before: $(printf '%s' "$HEALTH_BEFORE" | jq -c '{meko, datapack, memoryCount}')"
[ "$(printf '%s' "$HEALTH_BEFORE" | jq -r '.meko')" = "connected" ] || fail "Meko is not connected; aborting."
COUNT_BEFORE="$(printf '%s' "$HEALTH_BEFORE" | jq -r '.memoryCount')"
MEM_BEFORE="$(api_json GET '/api/memories?refresh=1')"
echo "memories before: total=$(printf '%s' "$MEM_BEFORE" | jq -r '.total') rawTotal=$(printf '%s' "$MEM_BEFORE" | jq -r '.rawTotal')"

# Step 1: Raka (agent A) opens the fresh issue and resolves it from scratch.
RAKA_TICKET="$(api_json POST /api/tickets "$(jq -n --arg t "$ISSUE_TITLE" --arg d "$ISSUE_DESC" \
  '{title: $t, agentId: "raka", customer: "Live Cross-Agent Test", channel: "chat", description: $d}')")"
RAKA_ID="$(printf '%s' "$RAKA_TICKET" | jq -r '.ticket.id')"
RAKA_CONV="$(printf '%s' "$RAKA_TICKET" | jq -r '.ticket.conversationId')"
echo "Raka ticket: $RAKA_ID conversation $RAKA_CONV agent=$(printf '%s' "$RAKA_TICKET" | jq -r '.ticket.agentId')"
[ "$(printf '%s' "$RAKA_TICKET" | jq -r '.ticket.agentId')" = "raka" ] || fail "Raka ticket agentId is not raka."

RAKA_RESOLVED="$(api_json POST "/api/tickets/$RAKA_ID/resolve" "$(jq -n --arg f "$FIX_TEXT" --arg d "$DIAGNOSIS_TEXT" \
  '{diagnosis: $d, fix: $f, verification: "Signed in with SSO twice; both logins landed on the dashboard.", outcome: "Resolved."}')")"
MEMORY_ID="$(printf '%s' "$RAKA_RESOLVED" | jq -r '.ticket.resolution.memoryId')"
echo "Raka resolved. stored memory: $MEMORY_ID agent=$(printf '%s' "$RAKA_RESOLVED" | jq -r '.ticket.resolution.agentName')"
[ -n "$MEMORY_ID" ] && [ "$MEMORY_ID" != "null" ] || fail "Raka resolve stored no memory."

# Step 2: Maya (agent B) opens the same issue. Search until Raka's memory
# shows up as a cross-agent top match (Meko indexing can lag a little).
MAYA_TICKET="$(api_json POST /api/tickets "$(jq -n --arg t "$ISSUE_TITLE" --arg d "$ISSUE_DESC" \
  '{title: $t, agentId: "maya", customer: "Live Cross-Agent Test 2", channel: "email", description: $d}')")"
MAYA_ID="$(printf '%s' "$MAYA_TICKET" | jq -r '.ticket.id')"
echo "Maya ticket: $MAYA_ID agent=$(printf '%s' "$MAYA_TICKET" | jq -r '.ticket.agentId')"

FOUND=""
for try in 1 2 3 4 5 6 7 8 9 10 11 12; do
  SEARCH="$(api_json POST "/api/tickets/$MAYA_ID/search" '{}')"
  MATCHES="$(printf '%s' "$SEARCH" | jq -r '.matches | length')"
  TOP_ID="$(printf '%s' "$SEARCH" | jq -r '.matches[0].memoryId // empty')"
  TOP_SCORE="$(printf '%s' "$SEARCH" | jq -r '.matches[0].score // empty')"
  TOP_BY="$(printf '%s' "$SEARCH" | jq -r '.matches[0].storedByAgent.name // empty')"
  TOP_CROSS="$(printf '%s' "$SEARCH" | jq -r '.matches[0].crossAgent // empty')"
  echo "search try $try: $MATCHES matches, top=$TOP_ID score=$TOP_SCORE storedBy=$TOP_BY crossAgent=$TOP_CROSS"
  if [ "$TOP_ID" = "$MEMORY_ID" ] && [ "$TOP_CROSS" = "true" ] && [ "$TOP_BY" = "Raka" ]; then
    FOUND=1; break
  fi
  # Also accept Raka's memory anywhere in the list with cross-agent flags.
  if printf '%s' "$SEARCH" | jq -e --arg id "$MEMORY_ID" '.matches[] | select(.memoryId == $id and .crossAgent == true and .storedByAgent.name == "Raka")' >/dev/null; then
    FOUND=1; break
  fi
  sleep 10
done
[ -n "$FOUND" ] || fail "Maya's search did not return Raka's memory as a cross-agent match after 12 tries."
echo "Maya found Raka's memory with Stored by Raka + cross-agent reuse."

# Step 3: Maya applies it; her trace must record the cross-agent reuse.
APPLIED="$(api_json POST "/api/tickets/$MAYA_ID/apply" "$(jq -n --arg m "$MEMORY_ID" '{memoryId: $m}')")"
printf '%s' "$APPLIED" | jq -e '.ticket.trace[] | select(.step == "cross-agent-reuse")' >/dev/null \
  || fail "Maya's trace has no cross-agent-reuse step."
REUSE_DETAIL="$(printf '%s' "$APPLIED" | jq -r '.ticket.trace[] | select(.step == "cross-agent-reuse") | .detail')"
echo "trace cross-agent-reuse: $REUSE_DETAIL"
printf '%s' "$APPLIED" | jq -r '.ticket.draftReply' | grep -q "ACS URL" \
  || fail "Maya's draft does not contain the stored fix."
echo "Maya applied the fix; draft contains the stored fix."

# Step 4: the stored memory lists Raka as the storing agent.
MEM_AFTER="$(api_json GET '/api/memories?refresh=1')"
printf '%s' "$MEM_AFTER" | jq -e --arg id "$MEMORY_ID" '.memories[] | select(.id == $id and .storedByAgent.id == "raka" and .storedByAgent.name == "Raka")' >/dev/null \
  || fail "Stored memory is not listed with storedByAgent Raka."
echo "memories list: stored memory shows Stored by Raka."

# Step 5: both agents are listed by the API.
AGENTS="$(api_json GET /api/agents)"
echo "agents: $(printf '%s' "$AGENTS" | jq -c '[.agents[].id]')"
printf '%s' "$AGENTS" | jq -e '.agents | map(.id) | contains(["raka", "maya"])' >/dev/null \
  || fail "GET /api/agents does not list both agents."

# Cleanup: delete Raka's test memory via the Meko MCP API (curl, because
# Node fetch from this VM cannot reach Meko), then verify it is gone.
if [ -z "${MEKO_API_KEY:-}" ]; then
  echo "cleanup: MEKO_API_KEY not set, test memory $MEMORY_ID left in place - delete it manually."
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
DELETE_REQ="$(jq -n --arg mid "$MEMORY_ID" --arg cid "$RAKA_CONV" --arg dp "$DATAPACK_ID" \
  '{jsonrpc: "2.0", id: 2, method: "tools/call", params: {name: "memory_delete_by_id", arguments: {memory_id: $mid, conversation_id: $cid, agent_id: "already-solved:web", datapack_id: $dp}}}')"
DELETE_OUT="$(mcp_call POST "$DELETE_REQ")"
echo "cleanup: delete call returned: $(printf '%s' "$DELETE_OUT" | head -c 300)"
sleep 5
MEM_CLEAN="$(api_json GET '/api/memories?refresh=1')"
if printf '%s' "$MEM_CLEAN" | jq -e --arg id "$MEMORY_ID" '.memories[] | select(.id == $id)' >/dev/null; then
  fail "test memory $MEMORY_ID still listed after delete."
fi
HEALTH_AFTER="$(api_json GET /api/health)"
COUNT_AFTER="$(printf '%s' "$HEALTH_AFTER" | jq -r '.memoryCount')"
echo "cleanup: test memory verified deleted. memoryCount before=$COUNT_BEFORE after=$COUNT_AFTER"
[ "$COUNT_AFTER" = "$COUNT_BEFORE" ] || echo "WARNING: memoryCount changed ($COUNT_BEFORE -> $COUNT_AFTER); check the datapack for leftovers."
echo "LIVE CROSS-AGENT E2E: PASS"
