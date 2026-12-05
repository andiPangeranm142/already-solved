# Live demo deployment

The demo runs locally with `MEKO_API_KEY=<key> npm start`. For judges to click
it, it needs a public host. Three free paths are ready. Pick one.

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

## Shared notes

- No re-seed needed: the 12 seed resolutions already live in the Meko
  datapack. `POST /api/seed-demo` is idempotent if seeding is ever needed.
- Local state (tickets, session metrics) lives in `DATA_DIR` and resets on
  restart/redeploy on either host. Meko memories persist in the cloud
  datapack, so past fixes survive restarts.
- The server already respects the `PORT` environment variable and binds all
  interfaces, so no code change is needed for either host.
