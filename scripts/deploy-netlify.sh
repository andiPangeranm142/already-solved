#!/usr/bin/env bash
# Deploy already-solved to Netlify production, then warm the cache.
# Uses the Netlify CLI binary directly: plain `npx netlify-cli` fails
# silently on this VM, and the CLI config lives under /tmp/netlify-config
# (legacy auth storage; the token is lost on a VM restart and needs a
# fresh `netlify login` ticket from Andi before redeploying).
# Costs 15 credits from the 300/month Free allowance.
# Usage: ./scripts/deploy-netlify.sh   (run from anywhere; cds to repo root)
set -u
cd "$(dirname "$0")/.."

CLI="$HOME/.npm/_npx/da5c1b6ea715e8b4/node_modules/netlify-cli/bin/run.js"
[ -f "$CLI" ] || { echo "DEPLOY FAILED: Netlify CLI binary not found at $CLI" >&2; exit 1; }
export XDG_CONFIG_HOME=/tmp/netlify-config NETLIFY_USE_LEGACY_AUTH_STORAGE=1

echo "deploying to Netlify production..."
node "$CLI" deploy --prod || { echo "DEPLOY FAILED: netlify deploy --prod" >&2; exit 1; }

./scripts/warmup.sh https://already-solved.netlify.app
