# Live demo deployment

The demo runs locally with `MEKO_API_KEY=<key> npm start`. For judges to click
it, it needs a public host. Two free paths are ready. Pick one.

## Option A — Render (recommended for the Demo Link)

Best for async judging (18–24 Jan): the URL stays valid for the whole
judging window. The free service sleeps after 15 minutes idle and wakes on
the next request (cold start ~30–60 seconds).

1. Commit and push `render.yaml` to GitHub.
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
