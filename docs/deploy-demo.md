# Live demo deployment

The demo runs locally with `MEKO_API_KEY=<key> npm start`. For judges to click
it, it needs a public host. Four free paths are ready. Pick one.

## Option C — Koyeb (recommended: no card required)

Best no-card path for async judging (18–24 Jan). Verified 5 Dec 2026 from
Koyeb's own Pricing FAQ + Instances docs and multiple 2026 guides: one `free`
web Service per organization (Frankfurt or Washington, D.C.; 512 MB RAM,
0.1 vCPU, 2 GB SSD), "You will never be charged when using the `free` web
Service", sign-up with GitHub or email, no credit card. The free instance
scales to zero after 1 hour without traffic and wakes on the next request
(cold start), so the URL stays valid for the whole judging window.

1. Koyeb dashboard → sign up with GitHub (`andiPangeranm142`).
2. Create a Web Service → GitHub → pick the `already-solved` repo,
   branch `main`.
3. Builder: Buildpack. Build command: `npm install --omit=dev`.
   Run command: `npm start`. Instance type: Free.
4. Set the `MEKO_API_KEY` environment variable (secret) in the dashboard.
   Never commit a key. Optionally also set
   `MEKO_DATAPACK_ID=c98ebdf5-cb4d-48e3-983f-1c247f223395`
   (only an identifier; access still requires the key).
5. Deploy, then verify:
   - `https://<service>-<org>.koyeb.app/api/health` → `status: "ok"`,
     `meko: "connected"`.
   - Open the dashboard, run a memory search on a seed ticket, confirm the
     decision trace renders.
6. Add the service URL as the Demo Link on the HackerEarth submission.

⚠️ STATUS 5 Dec 2026 — CONSOLE BROKEN, CLI BLOCKED ON TOKEN: the Koyeb
account exists (GitHub `andiPangeranm142`, org `andi-pangeran`, email
verified), but the web console `app.koyeb.com` renders only an empty shell
for this account (banner "Koyeb is joining Mistral!", no Services/Domains/
Secrets nav, no service-create form); reload, direct `/services` and
`/services/create`, and one-click deploy links all fail, while
status.koyeb.com reports all operational. The CLI route was tried next:
Koyeb CLI v5.13.0 (checksum-verified install) — but `koyeb login` is
PAT-only, it prompts "Enter your personal access token. You can create a
new token here (https://app.koyeb.com/user/settings/api)" and has no
OAuth/device-code flow. No token exists yet, so the CLI cannot log in.
UNTRIED: open the settings/API page directly in the already-logged-in
browser tab — https://app.koyeb.com/user/settings/api — it was never
attempted (only /services routes were). If that page renders, create a
token, then finish via CLI:
  koyeb login                                  # paste the token once
  koyeb secrets create MEKO_API_KEY --value-from-stdin < <path-to-key-file>
  koyeb apps init already-solved \
    --git github.com/andiPangeranm142/already-solved --git-branch main \
    --git-builder buildpack \
    --git-buildpack-build-command "npm install --omit=dev" \
    --git-buildpack-run-command "npm start" \
    --instance-type free --regions fra \
    --ports 3000:http --routes /:3000 --checks 3000:http:/api/health \
    --env MEKO_API_KEY='{{secret.MEKO_API_KEY}}' \
    --env MEKO_DATAPACK_ID=c98ebdf5-cb4d-48e3-983f-1c247f223395
  # then verify /api/health + dashboard search + decision trace as in step 5

## Option D — Vercel Hobby (fallback, no card, needs a small adapter)

Verified 5 Dec 2026: Hobby is $0, permanent, no credit card required
(100 GB transfer, 1M function invocations/month, non-commercial use only —
a hackathon demo qualifies). Caveat: Vercel runs serverless functions, NOT
a long-lived Node process, so the plain `http.createServer` app needs a
thin adapter (e.g. `api/index.js` exporting the existing request handler
as a function). No other code change: zero runtime dependencies, outbound
Meko HTTPS calls work, local DATA_DIR is ephemeral (fine — Meko memories
persist in the cloud datapack). Do NOT use Glitch as a fallback: Glitch
project hosting was switched off 8 Jul 2025 (glitch.me now 410).

1. Vercel dashboard → sign up with GitHub (`andiPangeranm142`) → import
   the `already-solved` repo → add the adapter + `vercel.json` if needed.
2. Set `MEKO_API_KEY` (secret) and `MEKO_DATAPACK_ID` env vars in Vercel.
3. Deploy, then verify `/api/health` → `status: "ok"`, `meko:
   "connected"`, plus dashboard search + decision trace.
4. Add the service URL as the Demo Link on the HackerEarth submission.

✅ STATUS 5 Dec 2026 — ADAPTER READY + VERIFIED LOCALLY, AUTH PENDING:
`api/index.js` + `vercel.json` written (commit `8dedfde`); the request
handler in `server/index.js` is now a named export (`handleRequest`) —
no product logic changed, `npm test` 24 pass / 0 fail / 1 skip (same as
baseline). Local adapter test against live Meko: rewritten `/api/health`
→ 200 `status: "ok"`, `meko: "connected"`, datapack
`meko_default_datapack`, memoryCount 12; `/api/memories` → total 12 /
rawTotal 13. `vercel.json` rewrites `/api/:path*` →
`/api/index?path=/api/:path*` (the function restores the original path
from the `path` query param), `maxDuration` 60, `DATA_DIR` →
`/tmp/already-solved-data` (writable inside functions).
⚠️ AUTH: no Vercel login exists on this VM — `/opt/hatch/bin/vercel`
is the Muse connector, not the CLI, and there is no VERCEL_TOKEN.
Connect at https://agent.meta.ai/connectors/connect/vercel (Andi signs
in with GitHub `andiPangeranm142`), then deploy via the connector's
`create_deployment` or the CLI (`vercel env add` + `vercel --prod`).
⚠️ KEY FILE NOTE: `hidden_files/meko-api-key.txt` is a NOTES file, not
a bare key — the key is on the line starting `Key: ` (line 8). Never
feed the whole file as the env value: it contains an em-dash and breaks
fetch with a ByteString error. Extract that line only, e.g.
`sed -n '8s/^Key: //p' <file> | vercel env add MEKO_API_KEY production`.

## Option A — Render (needs a credit card for new accounts)

Best for async judging (18–24 Jan): the URL stays valid for the whole
judging window. The free service sleeps after 15 minutes idle and wakes on
the next request (cold start ~30–60 seconds).

⚠️ BLOCKED 5 Dec 2026: Render requires a credit card for identity
verification (temporary $1 authorization, not charged) before any service
can be created on a new account — even on the free plan. A Render account
was created via GitHub (`andiPangeranm142`); no card was added. Use this
option only if a card is added to that account first.

1. Commit and push `render.yaml` to GitHub. (Done 5 Dec 2026, commit
   `1992bb0`.)
2. Render dashboard → New → Blueprint → pick the `already-solved` repo.
3. Set the `MEKO_API_KEY` environment variable in the Render dashboard.
   Never commit a key. `MEKO_DATAPACK_ID` is already in `render.yaml`
   (it is only an identifier; access still requires the key).
4. Deploy, then verify:
   - `https://<service>.onrender.com/api/health` → `status: "ok"`,
     `meko: "connected"`.
   - Open the dashboard, run a memory search on a seed ticket, confirm the
     decision trace renders.
5. Add the service URL as the Demo Link on the HackerEarth submission.

## Option B — GitHub Codespaces (live session only)

Good for a live Demo Day walkthrough, **not** for a persistent Demo Link:
a codespace stops after idle (default 30 minutes, max 4 hours) and the
forwarded URL dies with it. Judges clicking days later would get nothing.

1. Refresh the GitHub CLI scope once: `gh auth refresh -s codespace`.
2. Create a codespace from the `already-solved` repo (`.devcontainer/`
   installs dependencies automatically).
3. Set `MEKO_API_KEY` (and optionally `MEKO_DATAPACK_ID`) as a Codespaces
   secret for the repo, or export it in the codespace terminal.
4. Run `npm start`; forward port 3000 as Public. The URL works only while
   the codespace is running.

## Option E — Netlify Free (current path, 5 Dec 2026)

Free $0 forever, 300 credits/month hard limit, no card at signup (verified
against netlify.com/pricing 5 Dec 2026). A production deploy costs
15 credits. Serverless adapter `netlify/functions/api.js` bridges Netlify
Function events to the existing `handleRequest` (no product-logic change);
`netlify.toml` publishes `public/` and rewrites `/api/*` to the function.

### Ticket store: Netlify Blobs, not /tmp (6 Dec 2026)

The bug: the ticket queue and session log lived in `DATA_DIR`
(`/tmp/already-solved-data`), and /tmp is per-instance on Netlify.
Measured live while staging deck screenshots: 20 concurrent
`GET /api/tickets` returned 1 ticket on 14 calls and 19 on 6. A ticket
created on one instance could vanish from the queue when the next read
landed on another — a real risk when judges open the demo at the same
time and on Demo Day.

The fix (6 Dec 2026): tickets and session
entries live in a site-scoped Netlify Blobs store named
`already-solved-desk`, one key per ticket (`tickets/<id>.json`) and one
key per session entry (`sessions/<unique>.json`), with
`consistency: 'strong'` so a write is visible to every instance the
moment it returns. Per-key writes are the point: Netlify warns against
read-modify-write on a single blob key, and one key per ticket means
creates never overwrite each other (same-ticket overwrites are
last-write-wins, as before). The store interface is unchanged
(`server/lib/store.js` + `server/lib/blob-store.js` share one async
surface; `server/lib/ticket-store.js` picks the backend), so no
endpoint, response shape, or UI changed. `/api/health` reports the
live backend as `ticketStore` (`blobs` or `file`).

Why Blobs and not Meko: the app already creates a Meko conversation
per ticket, but Meko turns arrive late (7.9–35s observed) and
conversation reads are slow — a ticket store on Meko would show stale
queues and risk the 10s function cap on every queue read, and it would
pollute the 12-seed datapack. Blobs is the platform's own shared
store: the credentials arrive on each function event (a base64 JSON
blob in `event.blobs`, plus `x-nf-site-id` / `x-nf-deploy-id`
headers), and the adapter must connect them on every invocation
before the first store use, while the server creates the store lazily
inside `handleRequest` (`server/index.js`). This is NOT zero-config
at require time: the original 22f1419 wiring created the store once
at require (before any invocation existed) and never connected the
context, so `getStore()` found nothing and production silently fell
back to the per-instance file store — `/api/health` showed
`ticketStore: "file"` and the live concurrency check failed even
though the Blobs code was deployed (fixed 6 Dec 2026; see
`server/lib/ticket-store.js`). The second wiring trap, found the same
day: the SDK's `connectLambda(event)` helper also sets `edgeURL`
from the payload, and with `consistency: 'strong'` it then requires
an `uncachedEdgeURL` the Lambda payload does not carry — every strong
read throws `BlobsConsistencyError` and `GET /api/tickets` 500s.
The adapter therefore decodes `event.blobs` itself and sets the
context with siteID + token only (no `edgeURL`), so the client talks
to the Blobs API — the origin — where reads are always fresh and no
uncached URL is needed (`netlify/functions/api.js`,
`connectBlobsContext`). Blobs is included on every plan drawing from
the same 300-credit monthly pool (Netlify publishes no standalone
per-operation rate for Blobs; this demo moves a few KB of JSON in
tens of operations a day, far inside the pool), and a site-scoped
store persists across deploys. `@netlify/blobs` 11.x needs Node >=
22.12; Netlify's default Node is 24, so the current version is safe.
Verified from the official Blobs docs + `@netlify/blobs` README +
type definitions, 6 Dec 2026.

Backend selection (`server/lib/ticket-store.js`):
- `TICKET_STORE=blobs` — Blobs, and fail loudly (no silent fallback)
  if the Blobs context is missing. Set it with `netlify env:set` (or
  the UI/API): variables in `netlify.toml` `[build.environment]` do
  NOT reach Functions at runtime (Netlify docs), so the file cannot
  force this. Note: `netlify env:set` failed from this VM on 6 Dec
  2026 (CLI error `Missing required path variable 'account_id'`);
  production currently relies on auto-detect below — verify live via
  `/api/health` right after deploy (it must read
  `ticketStore: "blobs"`).
- `TICKET_STORE=file` — local JSON store, always.
- unset — auto-detect: Blobs when the platform-injected context is
  present, file store otherwise (local dev, tests).

Limits, honestly: the Blobs store persists across deploys, so demo
tickets and resolved-session counts accumulate until cleared — clear
them before Demo Day with the CLI (`netlify blobs:list
already-solved-desk --prefix tickets/` then `netlify blobs:delete
already-solved-desk <key>` per key; same for `sessions/`), or the
dashboard shows stale demo traffic. A deploy does not reset the queue
anymore (the old "fresh DATA_DIR starts at 0" pre-flight no longer
applies; the Meko datapack is unaffected by clearing Blobs). Strong
consistency costs slower reads than the eventual default; at demo
scale (tens of tickets) the list is still well inside the 10s cap.

⚠️ Free-plan synchronous functions cap at **10s** (cannot be raised on
Free; 26s needs Pro). Measured live 5 Dec 2026 through the adapter:
`/api/health` 2.2s, `/api/memories` 5.4s, search 0.7s. Since 6 Dec 2026
`/api/memories` can no longer hit the cap: it is stale-while-revalidate
(10-min TTL, background refresh) with an 8.5s fetch timeout, so the worst
case is a fast 503 (`MEMORIES_LOADING`, Try again), never a 502. Deploy
with `./scripts/deploy-netlify.sh`, which warms the cache right after
deploying so the first visitor never takes the cold hit.

1. `npx -y netlify-cli login` (OAuth via GitHub `andiPangeranm142`).
2. `netlify link` or `netlify sites:create --name already-solved` (Free).
3. Set env vars (production context). The key file is a NOTE, not the raw
   key — the 47-char key is on line 8 after `Key: `; extract it by pipe:
   `sed -n '8s/^Key: //p' <key-file> | netlify env:set MEKO_API_KEY --context production`
   `netlify env:set MEKO_DATAPACK_ID --context production` (= c98ebdf5-...)
   `netlify env:set DATA_DIR --context production` (= /tmp/already-solved-data)
4. `./scripts/deploy-netlify.sh` (deploys with the CLI, then warms the
   cache: `/api/health` + `/api/memories?refresh=1` + a cached read).
   Verify `/api/health` → `status: "ok"`, `meko: "connected"`, plus
   dashboard search + decision trace.
5. Add the site URL as the Demo Link on the HackerEarth submission.

## Shared notes

- No re-seed needed: the 12 seed resolutions already live in the Meko
  datapack. `POST /api/seed-demo` is idempotent if seeding is ever needed.
- Local state (tickets, session metrics) lives in `DATA_DIR` only for
  local dev and tests. On Netlify it lives in the shared Blobs store
  (see Option E) and persists across deploys; clear it before Demo Day
  with `netlify blobs:delete`. Meko memories persist in the cloud
  datapack, so past fixes survive restarts.
- The server already respects the `PORT` environment variable and binds all
  interfaces, so no code change is needed for Koyeb/Render/Codespaces.
