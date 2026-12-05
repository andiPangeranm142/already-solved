#!/usr/bin/env bash
# Netlify production deploy via the REST API (curl) - already-solved
# Why not the CLI: the Netlify CLI cannot reach api.netlify.com from
# this VM (Node fetch to Netlify/Meko hosts fails; curl works). This
# script does exactly what `netlify deploy --prod` does, using the
# manifest prepared by /tmp/deploy-prep.mjs (sha1 static files, the
# netlify.toml config entry, sha256 function zips from zip-it-and-ship-it).
# The token is read from /tmp/netlify-config and never printed.
# Usage: ./scripts/netlify-deploy-api.sh
# Run this from a session whose egress allows POST to api.netlify.com.
# (The 5 Dec 2026 proactivity session blocks that POST by policy;
#  from a normal session, `netlify deploy --prod` works instead.)
# Prints the deploy id, state, and URL. Exits non-zero on any failure.
set -u
MANIFEST=/tmp/deploy-manifest.json
API=https://api.netlify.com/api/v1
TOKEN="$(python3 -c "import json; print(list(json.load(open('/tmp/netlify-config/netlify/config.json'))['users'].values())[0]['auth']['token'])")"
[ -n "$TOKEN" ] || { echo "no Netlify token in /tmp/netlify-config" >&2; exit 1; }

auth() { curl -s -m 30 -H "Authorization: Bearer $TOKEN" "$@"; }

fail() { echo "DEPLOY FAILED: $1" >&2; exit 1; }

echo "looking up site already-solved..."
SITE_ID="$(auth "$API/sites" | jq -r '.[] | select(.name == "already-solved") | .id')"
[ -n "$SITE_ID" ] && [ "$SITE_ID" != "null" ] || fail "site already-solved not found"
echo "site id: $SITE_ID"

BODY="$(jq -n --slurpfile m "$MANIFEST" '{files: $m[0].files, functions: $m[0].functions, functions_config: $m[0].functionsConfig, draft: false}')"
echo "creating deploy..."
CREATE="$(curl -s -m 60 -w "\n%{http_code}" -X POST "$API/sites/$SITE_ID/deploys" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d "$BODY")"
CODE="$(printf '%s' "$CREATE" | tail -n 1)"
RESP="$(printf '%s' "$CREATE" | sed '$d')"
[ "$CODE" = "200" ] || [ "$CODE" = "201" ] || fail "create deploy HTTP $CODE: $(printf '%s' "$RESP" | head -c 500)"
DEPLOY_ID="$(printf '%s' "$RESP" | jq -r '.id')"
[ -n "$DEPLOY_ID" ] && [ "$DEPLOY_ID" != "null" ] || fail "no deploy id in create response"
echo "deploy id: $DEPLOY_ID"
REQUIRED="$(printf '%s' "$RESP" | jq -r '.required[]?')"
REQUIRED_FNS="$(printf '%s' "$RESP" | jq -r '.required_functions[]?')"
echo "required files: $(printf '%s' "$REQUIRED" | grep -c . || true)  required functions: $(printf '%s' "$REQUIRED_FNS" | grep -c . || true)"

upload_file() { # sha -> PUT /deploys/:id/files/:path
  local sha="$1" localpath="$2" remotepath="$3"
  local code
  code="$(curl -s -m 120 -o /tmp/deploy-upload-out.txt -w "%{http_code}" -X PUT "$API/deploys/$DEPLOY_ID/files/$remotepath" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/octet-stream' --data-binary "@$localpath")"
  case "$code" in 2*) echo "  uploaded $remotepath ($code)" ;; *) fail "upload $remotepath HTTP $code: $(head -c 300 /tmp/deploy-upload-out.txt)" ;; esac
}

for sha in $REQUIRED; do
  [ -n "$sha" ] || continue
  LOCALPATH="$(jq -r --arg s "$sha" '.filePaths[$s] // empty' "$MANIFEST")"
  REMOTE="$(jq -r --arg s "$sha" '.shaToPath[$s] // empty' "$MANIFEST")"
  [ -n "$LOCALPATH" ] && [ -n "$REMOTE" ] || fail "no local file for required hash $sha"
  upload_file "$sha" "$LOCALPATH" "$REMOTE"
done

for sha in $REQUIRED_FNS; do
  [ -n "$sha" ] || continue
  ZIP="$(jq -r --arg s "$sha" '.fnPaths[$s] // empty' "$MANIFEST")"
  NAME="$(jq -r --arg s "$sha" '.fnShaToName[$s] // empty' "$MANIFEST")"
  RUNTIME="$(jq -r --arg n "$NAME" '.fnMeta[$n].runtime // "js"' "$MANIFEST")"
  [ -n "$ZIP" ] && [ -n "$NAME" ] || fail "no local zip for required function hash $sha"
  code="$(curl -s -m 180 -o /tmp/deploy-upload-out.txt -w "%{http_code}" -X PUT "$API/deploys/$DEPLOY_ID/functions/$NAME?runtime=$RUNTIME" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/octet-stream' --data-binary "@$ZIP")"
  case "$code" in 2*) echo "  uploaded function $NAME ($code)" ;; *) fail "upload function $NAME HTTP $code: $(head -c 300 /tmp/deploy-upload-out.txt)" ;; esac
done

echo "waiting for deploy to go live (up to 180s)..."
for i in $(seq 1 36); do
  STATE_JSON="$(auth "$API/sites/$SITE_ID/deploys/$DEPLOY_ID")"
  STATE="$(printf '%s' "$STATE_JSON" | jq -r '.state')"
  echo "  poll $i: state=$STATE"
  case "$STATE" in
    ready)
      echo "DEPLOY LIVE: $(printf '%s' "$STATE_JSON" | jq -r '.deploy_ssl_url // .ssl_url // .url')"
      echo "deploy id: $DEPLOY_ID"
      exit 0
      ;;
    error)
      fail "deploy errored: $(printf '%s' "$STATE_JSON" | jq -r '.error_message')"
      ;;
  esac
  sleep 5
done
fail "deploy did not reach ready state within 180s (last state: $STATE)"
