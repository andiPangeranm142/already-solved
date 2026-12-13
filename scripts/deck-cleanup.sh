#!/usr/bin/env bash
# Delete every DECK-SHOT-* test memory the deck screenshot runs stored, then
# verify the datapack is back to the expected hosted baseline. Discovery is by marker text
# in the memories list, so cleanup works even when a screenshot run died
# midway and never wrote run-ids.json.
#
# Conversation ids are unreliable in the memories list (the app enriches
# them from its per-instance ticket store, and Netlify cold starts wipe
# that store — observed 6 Dec 2026: all six marker memories listed
# conversationId null). Proven the same day: memory_delete_by_id does NOT
# validate the conversation against the memory (a run-1 memory deleted
# fine with a run-4 ticket's conversation id). So cleanup uses one valid
# conversation id for every delete: any non-null one from the list, else a
# throwaway conversation created for the purpose.
# Modelled on scripts/live-conflict-e2e.sh (curl + Meko MCP, because Node
# fetch from this VM cannot reach Meko).
#
# Usage: MEKO_API_KEY=<key> ./scripts/deck-cleanup.sh [baseUrl]
#   The key is used ONLY for the MCP calls and is never printed.
# Exits non-zero if any marker memory survives or counts differ from
# EXPECTED_MEMORY_COUNT and EXPECTED_VISIBLE_TOTAL. Defaults match the
# hosted baseline: 13 visible resolutions including tester evidence.
set -u
BASE="${1:-https://already-solved.netlify.app}"
DATAPACK_ID="${MEKO_DATAPACK_ID:-c98ebdf5-cb4d-48e3-983f-1c247f223395}"
EXPECTED_MEMORY_COUNT="${EXPECTED_MEMORY_COUNT:-13}"
EXPECTED_VISIBLE_TOTAL="${EXPECTED_VISIBLE_TOTAL:-13}"

fail() { echo "DECK CLEANUP FAILED: $1" >&2; exit 1; }

[ -n "${MEKO_API_KEY:-}" ] || fail "MEKO_API_KEY is not set."

MCP="https://mcp.mekodata.ai/mcp"
mcp_call() { # mcp_call BODY -> SSE data lines only
  curl -s -m 30 -X POST "$MCP" \
    -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
    -H "Authorization: Bearer $MEKO_API_KEY" -d "$1" | grep '^data:' | sed 's/^data: //'
}
INIT_REQ="$(jq -n '{jsonrpc: "2.0", id: 1, method: "initialize", params: {protocolVersion: "2024-11-05", capabilities: {}, clientInfo: {name: "already-solved", version: "0.1.0"}}}')"
mcp_call "$INIT_REQ" >/dev/null

HEALTH_BEFORE="$(curl -s -m 20 "$BASE/api/health")"
echo "health before: $(printf '%s' "$HEALTH_BEFORE" | jq -c '{meko, memoryCount}')"
[ "$(printf '%s' "$HEALTH_BEFORE" | jq -r '.meko')" = "connected" ] || fail "Meko is not connected; aborting."

MEM="$(curl -s -m 30 "$BASE/api/memories?refresh=1")"
MARKER_IDS="$(printf '%s' "$MEM" | jq -r '.memories[] | select(.text | test("DECK-SHOT-")) | .id')"
COUNT="$(printf '%s' "$MARKER_IDS" | grep -c . || true)"
echo "marker memories found: $COUNT"
if [ "$COUNT" != "0" ]; then
  # One valid conversation id for all deletes (see header note).
  CONV_ID="$(printf '%s' "$MEM" | jq -r '.memories[] | select(.conversationId != null) | .conversationId' | head -n 1)"
  if [ -z "$CONV_ID" ] || [ "$CONV_ID" = "null" ]; then
    CREATE_REQ="$(jq -n --arg dp "$DATAPACK_ID" \
      '{jsonrpc: "2.0", id: 2, method: "tools/call", params: {name: "conversation_create", arguments: {agent_id: "already-solved:web", title: "deck cleanup", metadata: "{\"purpose\":\"cleanup\"}", datapack_id: $dp}}}')"
    CONV_ID="$(mcp_call "$CREATE_REQ" | jq -r '.result.structuredContent.result | fromjson | .id // empty' 2>/dev/null)"
    [ -n "$CONV_ID" ] || fail "could not obtain a conversation id for the deletes."
    echo "created throwaway conversation $CONV_ID for the deletes."
  else
    echo "using conversation $CONV_ID from the memories list for all deletes."
  fi
  FAILED=""
  while read -r mid; do
    [ -n "$mid" ] || continue
    REQ="$(jq -n --arg mid "$mid" --arg cid "$CONV_ID" --arg dp "$DATAPACK_ID" \
      '{jsonrpc: "2.0", id: 2, method: "tools/call", params: {name: "memory_delete_by_id", arguments: {memory_id: $mid, conversation_id: $cid, agent_id: "already-solved:web", datapack_id: $dp}}}')"
    OUT="$(mcp_call "$REQ")"
    if printf '%s' "$OUT" | grep -q "Memory deleted successfully"; then
      echo "cleanup: deleted $mid"
    else
      echo "cleanup: FAILED to delete $mid: $(printf '%s' "$OUT" | head -c 200)"
      FAILED="$FAILED $mid"
    fi
  done <<EOF
$MARKER_IDS
EOF
  [ -z "$FAILED" ] || fail "could not delete:$FAILED"
  sleep 5
fi

MEM_AFTER="$(curl -s -m 30 "$BASE/api/memories?refresh=1")"
LEFT="$(printf '%s' "$MEM_AFTER" | jq -r '.memories[] | select(.text | test("DECK-SHOT-")) | .id')"
[ -z "$LEFT" ] || fail "marker memories still listed after delete: $LEFT"
HEALTH_AFTER="$(curl -s -m 20 "$BASE/api/health")"
COUNT_AFTER="$(printf '%s' "$HEALTH_AFTER" | jq -r '.memoryCount')"
TOTAL_AFTER="$(printf '%s' "$MEM_AFTER" | jq -r '.total')"
echo "after cleanup: total=$TOTAL_AFTER memoryCount=$COUNT_AFTER"
[ "$COUNT_AFTER" = "$EXPECTED_MEMORY_COUNT" ] || fail "memoryCount is $COUNT_AFTER, expected $EXPECTED_MEMORY_COUNT."
[ "$TOTAL_AFTER" = "$EXPECTED_VISIBLE_TOTAL" ] || fail "memories total is $TOTAL_AFTER, expected $EXPECTED_VISIBLE_TOTAL."
echo "DECK CLEANUP: PASS (marker memories gone, hosted baseline preserved)"
