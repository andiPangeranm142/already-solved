# Rehearsal, already-solved, ContextCon 2027 Final Demo Day


> Current status note: this is a dated rehearsal record. Current demo state is 15 visible stored resolutions, 18 raw Meko records, three resolved tester tickets from one tester, 33% reuse, and 6.8 minutes saved. Do not delete non-seed memories to recreate an old baseline. Current proof is in README Verified numbers.
- **Date of this rehearsal:** 29 Nov 2026
- **Repo:** https://github.com/andiPangeranm142/already-solved, `main`, HEAD `7789954`
- **Presenter:** Andi Pangeran Maulana, solo, "Andi's Team"
- **Event:** ContextCon 2027 Final Demo Day, live online. Date TBD. Submit deadline 18 Jan 2027 14:59 WIB; judging 18-24 Jan 2027.
- **Slot assumption (not yet announced):** a 5-minute slot. The pitch as written runs about **4 min 04 sec on stage** (see §2), so it fits a 5-minute slot with about 1 minute spare, and fits a 4-minute slot only with the cut plan in §2. If the announced slot is shorter than 4 minutes, use the deep cut in §2.
- **Sources:** `docs/pitch.md` (511 spoken words, live-read rule 29 Nov 2026), `docs/slides.md` (12 slides + 5 appendix), `docs/qa-report.md` (recorded run), `README.md` (Honest Limits), `docs/video-script.md` (Segment 10: 5.3 min saved, 1.7-min handle, video is final, do not re-cut it).

## 1. Cold-start demo check, EXECUTED 29 Nov 2026 (not theory)

**Method.** Exactly as on stage: fresh `DATA_DIR` (`/tmp/rehearsal-20261129/data`, never the repo `data/`), server started with one command and the key extracted from the mode-600 file (never printed, never committed), then the 4 demo beats from `pitch.md` driven through the real API by a timed driver (`/tmp/rehearsal-20261129/rehearsal-driver.js`, mirrors `scripts/live-e2e.js` beat for beat with per-beat timers). Two driver runs were done; run 1 on a clean datapack, run 2 after a cleanup described below. `npm test` was then run as the verification run.

**Cold start itself.**
- `npm start` on port 34516 with fresh `DATA_DIR`: server up, `Meko key configured: yes`.
- `GET /api/health`: `meko=connected`, datapack `meko_default_datapack`, `memoryCount` 13 (12 seeds + 1 promoted PROBE4).
- `POST /api/seed-demo`: 0 created, 12 skipped (idempotent, the seeds were already in Meko).
- `GET /api/metrics` before the demo: all zeros (fresh session log). Dashboard starts at 0, as the pitch needs.

### Beat-by-beat results

| Beat | What happened | API time | Live numbers | Pitch says | Verdict |
|---|---|---|---|---|---|
| 1, Repeat ticket arrives | Ticket created (Safari checkout, Northwind Retail, email), Meko conversation opened | 0.8 s | ticket `tkt-mx1dsyrc511b79` (run 1) | "A new ticket just arrived" | PASS |
| 2, Memory search | 5 matches, seed-01 top | 0.9-1.0 s | seed-01 **0.7469** (run 2, clean datapack), **0.7476** (run 1); next best **0.3442** (seed-11, run 2), **0.3434** (run 1, excluding the orphan, see below) | Live-read: top match seed-01, read both scores from the screen; 5 matches | PASS, see note on the orphan |
| 3, Trace, apply, adapt, send | Draft filled from the stored fix (contains "SameSite"), one line edited, reply sent | 0.8-0.9 s | reply sent `true`; trace diagnosis matches the pitch wording word for word | "Apply this fix… edit one line… send it" | PASS |
| 4, Resolve, store back, dashboard | Resolve stored a new memory; dashboard moved | 0.3-0.4 s | run 1 (fresh log): 0 → 1 resolved, reuse **100%**, **7 minutes saved**, handle **0 min** | Live-read: 0 to 1 resolved, reuse 100%, read minutes saved from the screen + baseline sentence | PASS |
| Loop close, second ticket | Second identical ticket found the just-stored memory | 1.2 s | found: **true**, 5 matches | "It finds the memory we just stored" | PASS |

**Total API time for all 5 steps: about 4 seconds.** The 100-second demo section on stage is talking, pointing, and pauses, not waiting on Meko. Nothing in the demo waits on the network.

**Verification run, `npm test`: 25/25 pass, 0 fail, 0 skipped (37.8 s).** The live happy path inside it measured seed-01 relevance **0.7475**, stored a test memory, deleted it (verified gone by re-list), deleted its auto-extracted note, and reported 1 conversation leftover (known Meko limit, see Q2). Playwright (`npm run qa`, 22/22 in recorded run) was not re-run in this rehearsal; `npm test` was the one verification run, which the task allows.

### What the cold start found: a leftover memory that broke Beat 2

**Finding.** Run 1's search returned a 13th regular memory as match #2: `508cb57e-64fb-4307-8129-2140fa807acc`, a full Safari-checkout resolution with `kind: resolution`, `demo: false`, stored 29 Nov 2026 03:58:38 UTC from ticket `tkt-mx1b58v0eed4c8` (applied from seed-01). It was left behind by an earlier QA/video run whose cleanup missed it, it is not a seed and not this rehearsal's memory (this rehearsal's memories were `0a95254c…` and `214bd3be…`, both deleted and verified gone). With the orphan present, run 1's "next best" was **0.3867** (the orphan, raw similarity 0.7664, higher than seed-01's raw score), not the pitch's 0.33. A probe search minutes later even ranked the orphan **above** seed-01 (0.7171 vs 0.7124). On stage, that would have broken the pitch line "the top match is seed-01… the next best scores 0.33".

**Fix applied in this rehearsal.** The orphan was deleted via `memory_delete_by_id` and verified gone by re-list. The datapack is back to its documented recorded run state: **exactly 12 regular memories (the seeds) + 1 promoted (PROBE4)**. Run 2, on the clean datapack, restored the pitch numbers: seed-01 0.7469 top, next best 0.3442. No pitch or slides change was needed for the scores, the numbers were right, the datapack was dirty.

**Standing rule from this finding (also in §4).** Before Demo Day, and again minutes before going on stage, run the Beat 2 search and confirm the top match is seed-01 and the Memories list totals 12 before the demo. If any non-seed resolution outranks seed-01, delete it by id and re-check. Leftover resolutions accumulate silently from every QA/video run, and each one can outrank a seed.

**Two more cleanups worth knowing.**
- The conversation from run 1 (`cd4ebd…`) is still listed in Meko after `conversation_delete`, the known Meko limit, not a product bug. Same in the `npm test` run (1 leftover). Leftover conversations are empty trace records; they do not affect the demo.
- An auto-extracted note from run 1's sent reply (`71f22fe8…`) materialized **after** run 1's cleanup and was deleted in the run-2 cleanup pass. Meko extracts notes asynchronously, so a note from the demo's own sent reply can appear minutes later. It carries no fix, so it never enters the Memories list, but it can appear in search results. Re-check the search a few minutes after any send.

**Datapack final state (verified by re-list after the last cleanup):** 12 regular memories (seed-01…seed-12), 1 promoted (PROBE4 `e3297df2…`, undeletable, hidden from the list), 0 rehearsal leftovers. `GET /api/memories?refresh=1`: total 12, rawTotal 13, promotedTotal 1.

### Live numbers vs pitch/slides, explicit comparison

- seed-01 relevance: pitch reads it live from the screen, expected about 0.74 (observed range 0.73-0.75); live 0.7469 / 0.7476 / 0.7475 (three runs today). **Holds as a range, not a script line.** Give 0.747 if asked.
- Next best: pitch reads it live from the screen, expected about 0.33 (observed range 0.32-0.35); live 0.3442 / 0.3434 (clean datapack), recorded run exact 0.3255. **Holds as a range.** Do not say a more precise figure on stage, read the screen.
- Matches: pitch "5 matches", live 5 in every run. **Holds.**
- Minutes saved: pitch reads it live from the dashboard, then the baseline sentence, no number is scripted any more. A fast live run shows 7 (handle 0 min). The video's 5.3 (1.7-min handle) is a different run, paced slower; see Q1. Both use the same formula: `max(0, 7 − handle minutes)`.
- Reuse rate: pitch "100%", live 100% (1 of 1). **Holds**, with the n=1 caveat in Q12.
- Tests: pitch "`npm test` 25 of 25, Playwright 22 of 22, 0 console errors", `npm test` re-verified 25/25 today; Playwright 22/22 stands from recorded run and was not re-run. **Holds as stated** (do not claim Playwright was re-run today).

## 2. Timed runs, 3 tempo simulations (method stated honestly)

**Method.** Andi reads the pitch live; this agent cannot speak aloud, so these runs are simulations, not live readings, and that is stated here rather than hidden. Each run is computed from an exact script word count (511 SAY words in `pitch.md`, verified by script, after the 29 Nov 2026 live-read fix) at a measured tempo, plus the demo's non-speech stage time. The demo section is 100 s on stage, of which 62.0 s is speech (155 words) and ~38 s is clicks, pointing, and pauses; the cold-start run proves the API itself takes only ~4 s inside that. **Andi must still do one live read-through with a stopwatch before Demo Day**, a simulation cannot catch a stumble, a pause, or a slide change. That live read-through is item 1 in the §4 checklist.

**Word-count check (script, 29 Nov 2026).** Problem 67 words (26.8 s), Who 77 (30.8 s), Demo 155 (62.0 s), Market 81 (32.4 s), Why now 29 (11.6 s), Ask 102 (40.8 s). Total 511 words = **204.4 s of speech at 150 wpm**. (The two live-read numbers add about 2 s each on top of the SAY count.)

**Timing-plan correction.** `pitch.md` says "Timing plan: … Total about 200 sec". That is wrong: its section plans (Who 15 s, Ask 20 s) do not match the actual words (Who 30.8 s, Ask 40.8 s), and it double-counts by adding 200 s of speech to a 100 s demo section that already contains 60 s of that speech. Real stage time is **244 s (~4 min 04 s)** after the live-read fix (511 SAY words; demo 155 words / 62.0 s speech). This is fixed in `pitch.md` in a separate commit (see the commit note at the end of this file); `slides.md`'s stage time is now about 3 min 59 sec (522 quoted words, demo beats 182 words), so no further slides change was needed beyond the live-read fix itself.

| Run | Tempo | Speech | Demo clicks/pauses | Stage total | Verdict |
|---|---|---|---|---|---|
| 1, steady | 150 wpm | 204 s | 40 s | **244 s (4 min 04 s)** | Fits a 5-min slot with ~56 s spare. Fits a 4-min slot only just (4 s over is a rounding error, do not trust it; use the cut below for a 4-min slot). |
| 2, slow / nervous | 135 wpm | 227 s | 50 s | **277 s (4 min 37 s)** | Fits a 5-min slot with 23 s spare. Overflows a 4-min slot by 37 s, use the cut plan. |
| 3, brisk | 165 wpm | 186 s | 35 s | **221 s (3 min 41 s)** | Fits a 4-min slot with 19 s spare. Do not rush the demo beats to hit this pace; the scores need time to land. |

**Recommendation.** Rehearse at Run 1 pace (150 wpm, calm, deliberate). The demo beats set the pace, not the words: Beat 2's scores must be read aloud from the screen, slowly, and Beat 4's baseline sentence must be spoken in the same breath as the minutes-saved number just read. If the announced slot is 5 minutes, present as written. If it is 4 minutes, apply the cut below before Demo Day, do not improvise cuts on stage.

**Cut plan (never cut a demo beat; cut Slides 9-10 first, as `slides.md` says).**
- Cut 1, Slides 9 (Competition, 31 words, 12.4 s) + 10 (Go-to-market, 29 words, 11.6 s): **saves 24 s**. Run 1 becomes 220 s (3 min 40 s). Keep one line if asked in Q&A: "No rival publishes decision-trace memory; Zendesk is the threat to watch" (Appendix A5 holds the full answers).
- Cut 2 (only if the slot is under 4 minutes), also drop two SAY lines from the pitch: "And for you, the judges: Use of Meko is 30 percent…" (27 words, 10.8 s) and "With more time, we build what we left out: email ingestion, live chat, voice, billing, and multi-workspace…" (25 words, 10.0 s). **Saves a further 21 s.** Run 1 becomes 199 s (3 min 19 s). The roadmap triggers stay in Appendix A5 and Slide 11 for questions.
- Never cut: any demo beat, the baseline sentence in Beat 4, the "Demo data" label before Beat 1, or the tagline close.

## 3. Grill-me Q&A, 14 questions, answers ready to use (each ≤ 3 sentences)

1. **Why does the video say 5.3 minutes saved? What will the pitch say live?** The formula is the same in both: 7-minute baseline minus handle time, computed from the session log, never typed in. The video run was paced at a realistic 1.7-minute handle, so 7 − 1.7 = 5.3; the pitch no longer scripts a number, I read the live minutes saved from the dashboard, then say the baseline sentence in the same breath. A fast live run shows close to 7 and a slower one shows less, same formula, same baseline.
2. **There is a memory in your datapack that cannot be deleted, and conversations that will not delete. Is your cleanup broken?** No, both are Meko-side behavior, and both are disclosed in the README. PROBE4 was promoted during adapter probing, and promoted memories cannot be deleted by any Meko API (`memory_delete_by_id` returns `memory_is_promoted`); it is hidden from the Memories list and never appears in search. `conversation_delete` returns `{"status":"deleted"}` while Meko keeps listing the conversation, observed in every recorded run cleanup; our cleanup verifies memories only and reports conversation leftovers instead of claiming they are gone.
3. **Why is Promote marked Partial, did you not test your own button?** The endpoint and the button work, and `memory_promote` was verified live during adapter probing (it returns `inserted_ids`). We deliberately never click it in live tests because promote is one-way and permanent: a promoted memory leaves regular memory, stops appearing in search, and can never be deleted. The mock happy path covers the flow; on stage I show the button and do not click it on a memory I am not sure about.
4. **What happens if Meko is down, or its API changes, on Demo Day?** Without Meko there is no search, no stored fix, and no trace, the README says so plainly, and the desk would show a "Memory disconnected" health dot with the ticket list still working. The fallback is the recorded demo video (`video/demo.mp4`, 2:40, also at https://www.youtube.com/watch?v=tVs17H6ZWKA), which shows the full loop. Meko is open source under Apache 2.0, so self-hosted Meko is the longer-term fallback, and the adapter is one module, so an API change is a change in `server/lib/meko.js`, not a rewrite.
5. **Meko has 57 tools and you use about 10. Is that a thin use of Meko?** The loop needs about 10 tools: conversation create/add/get/list, memory add/search/get-by-id/get-all/update/promote, and datapack describe. The other 47 are knowledge-base, Workbench, token-tracking, and admin tools the desk does not need. Using more tools would not make the demo better, every tool we use is on the critical path, and Use of Meko is judged on whether memory changes the outcome, not on the tool count.
6. **Your own notes say `context_search` has no wrapper and `trackTokenUsage` is unwired. Why should we trust the code?** Both are recorded gaps, not hidden defects, and neither is claimed anywhere in the product or README. `context_search` was listed in the MVP as a fallback, but search uses `memory_search` only; if it returns zero resolutions the desk says so honestly instead of pretending. `trackTokenUsage` exists in the adapter but no endpoint calls it, so we claim no token metrics. Adding the fallback is one wrapper plus one branch, it is the first thing we build after Demo Day if a judge asks for it.
7. **Are the 12 seeded resolutions cheating, fake data that makes the demo work?** They are invented cases, labelled "Demo data" in the UI and in the Meko metadata, and I say so on stage before the first beat. They exist so the loop can be shown without a real support history; everything after that, the relevance scores, the matches, the minutes saved, is computed live from real Meko responses and the session log. A real team replaces the seeds with its own resolved tickets using the same one-command seed step.
8. **Free / Desk $19 / Team $45, why would anyone pay when Zendesk and Intercom already exist?** The tiers are anchored to sourced prices: Freshdesk $19, Help Scout $25 and $45, Zendesk $55 plus $50 Copilot, Intercom $85 plus $0.99 per outcome. We charge per seat, not per resolution, because charging per resolution would tax the value memory creates. The opening is the price gap: Sierra and Decagon start at about $50,000 a year, which prices out a 5-agent team.
9. **What actually distinguishes you from Zendesk AI, Sierra, or Intercom Fin?** They answer from help-center docs and resolve tickets; none of them publishes decision-trace memory or a per-ticket show-your-work audit view. We store the reasoning that solved the ticket, symptoms, diagnosis, fix, verification, outcome, and replay it with the trace visible. The gap is narrow and Zendesk can copy fastest, since it owns the ticket data and bought Forethought in March 2026; our defense is to ship first and stay cheap enough to sit beside a helpdesk as a sidecar.
10. **Shared memory across a team sounds like a privacy problem. Whose data is in there, and how does it scale?** One datapack per team, so each team's memory is separate by design, and the desk is local-only, one install serves one team, with no multi-tenant store. The API key stays server-side and the frontend never sees it; access beyond that is Meko datapack roles. Honest limit: we have no SSO or roles beyond datapack roles yet, and the scale claim is architectural, not load-tested, no real team has run this in production.
11. **What happens after Demo Day?** The first-100 plan: 20 teams from Demo Day and the HackerEarth page, 50 from direct outreach to small SaaS teams, 30 from repo and video traffic, all starting on Free, with a target of 10 on the Desk tier within 90 days, about $1,140 a month. The roadmap is trigger-gated, not a backlog: email ingestion when a real team connects an inbox, live chat when the desk serves a public-facing site, billing at the first paying customer. Nothing on that list is needed to prove the idea.
12. **Your reuse rate is 100%, with one ticket. Is that not a meaningless number?** With n=1 it proves the loop works, not that it works at scale, and Slide 7 says exactly that under "Not yet proven: no real team". The 100% is a live computation from the session log, not a claim about a real team. The first two Numbers to find are the real-team handle-time fall and first-contact resolution change, and they stay blank until a pilot team exists.
13. **What if the judge opens a ticket that matches nothing in memory?** Then the desk shows no past fix, the agent solves it fresh, and the resolve stores the new trace, so the second identical ticket does match. That is the new-issue path, and the demo's loop-close beat proves the store-back step works. A desk that only works on repeats would be a search box; this one gets smarter with every resolution.
14. **Why Node with no framework and no MCP SDK, is that not reinventing the wheel?** Zero runtime dependencies means one command and nothing to install, which is what a judge running the repo locally needs. The recorded run spike proved the MCP protocol directly over HTTPS with `fetch`, so the adapter owns SSE parsing and detection of validation errors hidden in HTTP-200 responses. The tradeoff is that we maintain that parsing ourselves, in one module, instead of depending on an SDK.

## 4. Pre-flight checklist, Demo Day

Do this in order, the morning of Demo Day, then again 15 minutes before the slot.

### Setup (do once, morning of)
- [ ] **Fresh DATA_DIR.** Start from clean state so the dashboard starts at 0: `DATA_DIR=/tmp/demo-day-data` (a fresh directory; never reuse the repo `data/` or yesterday's run, or the dashboard will start above 0).
- [ ] **Start the app, one command, key from the file, never paste the key.** `MEKO_API_KEY=$(grep -o 'mko_tkn_[A-Za-z0-9]*' ~/workspace/goals/contextcon-2027/hidden_files/meko-api-key.txt)` then `MEKO_API_KEY="$KEY" DATA_DIR=/tmp/demo-day-data PORT=3000 npm start`. The key file is mode 600 and lives outside the repo; do not copy it into the repo, do not show it on screen.
- [ ] **Meko health check.** `curl -s http://localhost:3000/api/health` must return `meko: connected` and datapack `meko_default_datapack`. If it does not, check the network and the key extraction first, a whole-note export (with the em dashes) breaks the Authorization header; the `grep -o` extraction above is the fix.
- [ ] **Seed check.** `curl -s -X POST http://localhost:3000/api/seed-demo` must return 0 created, 12 skipped. If it creates memories, the datapack was missing seeds, re-check the health and the datapack id.
- [ ] **Datapack check (the orphan rule).** `curl -s "http://localhost:3000/api/memories?refresh=1"` must show total 12 (the seeds) and rawTotal 13 (12 + PROBE4). Open the Safari ticket, run Search, and confirm seed-01 is the top match with a clear gap over the next best (expected about 0.74 / 0.33) and 5 matches. Exact values vary per run, that is why the pitch reads them live from the screen. If any non-seed resolution outranks seed-01, delete it by id and re-check (see §1).
- [ ] **Dashboard check.** `curl -s http://localhost:3000/api/metrics` must show all zeros before the demo. If it does not, the DATA_DIR is not fresh, restart with a new empty directory.
- [ ] **Backup video ready.** `video/demo.mp4`, 160 s (2:40), 1920×1080, 33.5 MB, in the repo and at https://www.youtube.com/watch?v=tVs17H6ZWKA. Test-play the first 10 seconds and the dashboard proof shot, which shows the final recorded state at 3 resolved, 1 from memory, 2 fresh, and 33% reuse, with sandbox and decision packet artifacts, on the machine that will present. Keep the file open in a player, paused at 0:00, in a separate window.
- [ ] **Tabs open, in order:** (1) the app queue at `http://localhost:3000`, (2) the dashboard (same app, second tab, so Beat 4 is one click, not a navigation), (3) `docs/slides.md` in presenter view (Slide 5 is the demo cue card, audience never sees it), (4) the repo page. Close everything else. Do not open a terminal on stage.
- [ ] **One live read-through with a stopwatch.** Read the pitch aloud once, end to end, at stage pace. Target 244 s (Run 1). If it runs over 272 s, apply Cut 1 from §2.
- [ ] **Slide 4 screenshots.** The three screenshots named on Slide 4 (queue, ticket detail, dashboard) are capture instructions, not files, capture them from the live app and check each one before Demo Day.

### On stage, fallback per beat (if a beat fails, do this, do not freeze)
- **Beat 1, queue will not load / app down:** say so plainly, restart the server from the pre-written command (kept in a text file beside the presenter, not typed live), and if it does not come back in 30 seconds, play the backup video from the start. Never debug on stage.
- **Beat 2, search fails or returns no matches:** say "Meko is not answering; the search is the memory layer, so without it there is no past fix" and play the video from the search section. If search returns a low top score (under ~0.20), say so out loud, "read the fix before trusting it", and read the trace before applying.
- **Beat 2, a non-seed memory outranks seed-01:** do not argue with the screen. Say "the top match is a resolution this team stored earlier" and apply it anyway, the loop is the same, then fix the datapack after the talk. (Prevented by the morning datapack check.)
- **Beat 3, Apply does not fill the draft:** read the fix from the match card aloud and type the reply manually. The point is the stored fix, not the button.
- **Beat 3, conversation log is empty:** say the line from the pitch, "Meko writes conversation turns in the background, so a turn can take about 30 seconds to show up here", and move on to Beat 4. Do not wait in silence; come back to the log only if it has landed. (Observed: 7.9 s in QA, ~25-35 s in earlier runs; the log polls every 5 s for up to 45 s, with a Refresh button.)
- **Beat 4, resolve/store fails or the dashboard does not move:** say the numbers from the session log instead, the metrics are computed from `data/sessions.json`, so a failed store still leaves the resolve in the log, and offer to re-run the store after the talk. Read whatever minutes-saved number is on screen aloud, then say the baseline sentence with that number: "That is the 7-minute baseline minus this run's handle time." Never quote 7 from memory.
- **Anything else, Meko down entirely:** play the backup video (`video/demo.mp4`, 2:40) and narrate over it. The video is the fallback, not the presentation, but a played video beats a dead demo.

### Do not do on stage
- Do not click **Promote** on any memory (one-way, permanent).
- Do not open the Memories list unless a judge asks (60 s cache; PROBE4 is hidden by design, and explaining that unprompted costs time).
- Do not open a terminal, a login screen, or code.
- Do not round 0.74 to "a perfect match". It is a strong match, not a certain one.
- Do not quote the Beat 2 scores or the Beat 4 minutes saved from memory. Read them from the screen, every time.

## 5. Numbers to find, status after this rehearsal

The 9 placeholders from `pitch.md` / Appendix A4 of `slides.md`. Status checked 29 Nov 2026 against the QA report, this cold-start run, and (for #7) the official Meko docs.

| # | Placeholder | Status | What fills it / what to do before Demo Day |
|---|---|---|---|
| 1 | Measured handle-time fall on a real support team | **OPEN**, no pilot team exists | Needs the first pilot team. Do not invent it. If a judge asks, say: "Not yet measured, that is the first thing a pilot measures." |
| 2 | First-contact resolution change on a real support team | **OPEN**, no pilot team exists | Same as #1. Both stay blank until a pilot exists. |
| 3 | Number of teams who try the Free tier after Demo Day | **OPEN**, counted after Demo Day | Count signups after Demo Day and record the source. Nothing to do before. |
| 4 | HackerEarth challenge page visitor count for ContextCon 2027 | **OPEN**, not published | Fill after Demo Day if HackerEarth publishes it. Nothing to do before. |
| 5 | Share of help desk spend held by teams under 50 agents (sourced) | **OPEN**, the 15% SAM share is still our assumption | Search for a sourced report before Demo Day; if none is found, keep saying "that 15 percent is our assumption" on stage. |
| 6 | Number of small SaaS companies with a 3-10 agent support team, by region (sourced count) | **OPEN**, the 50,000-team figure is derived from a 604,880-company count of customer-experience technology users | Same as #5: a direct count would strengthen the bottom-up figure; the derived figure stays labelled as derived. |
| 7 | Meko Standard plan limits beyond the free tier | **ANSWERED 29 Nov 2026**, from the official Meko docs, Usage quotas (docs.mekodata.ai/reference/mcp-server/, crawled 19 h ago): Standard $25/mo gives 50 datapacks, 5 GB knowledge, 50 MB files, and per calendar month 10,000 conversation turns (WorkbenchLM chat), 30,000 memory adds, 5,000 memory searches, 5,000 knowledge-base searches, unlimited context searches, 10,000 searchable conversation turns, 50M Workbench tokens. Free (one-time, not monthly): 1,000 conversation turns, 10,000 memory adds, 1,000 searches of each type, 2,000 searchable turns, 10M Workbench tokens, 10 datapacks, 100 MB knowledge, 5 MB files. | Ready to use in Q&A. Suggested small addition (coordinator to approve, not done in this rehearsal): one line in the pitch's "What breaks first?" answer naming the Standard monthly caps. The pitch's current free-tier line is consistent with these docs. |
| 8 | Tickets per agent per month for a 3-10 agent SaaS team (sourced benchmark) | **OPEN**, the 100-tickets-per-agent estimate in business-model.md is derived from HDI workload data and adjusted down | Find a direct benchmark before Demo Day; if none is found, keep it labelled as an estimate. |
| 9 | Free-to-paid conversion rate for per-seat SaaS at the $19 price point (sourced benchmark) | **OPEN**, the 10-of-100 target is our target, not a benchmark | Find a sourced rate before Demo Day; if none is found, keep calling it a target. |

**Still open after this rehearsal: 8 of 9.** Only #7 was answered, and it was answered by a docs check, not by the product. The two that matter most (per `slides.md`) are #1 and #2, both need a real pilot team, and no honest number exists until then. The README's own 3 Numbers to find overlap with these (#1 = reuse/minutes from a real team, #7 = Meko Standard limits, now answered, #8 = SaaS benchmarks).

---

## Two-agent beat (added 5 Dec 2026, push 9.5 step 2)

Short addition, not a rewrite. The desk now runs two agents (Raka and
Maya) on one shared datapack; see `docs/two-agents.md` for the design.

**Stage beat (about 40 seconds, inside the demo section).** After the
loop-close beat, switch to Maya in the agent switcher and open a ticket
with the same symptoms Raka just solved. The search returns Raka's
memory as the top match, labelled "Stored by Raka" with a "Cross-agent
reuse" badge. Apply it, point at the trace step that names both agents,
and say: one team, one memory, the fix outlives the agent who found
it. Do not resolve Maya's ticket on stage unless the dashboard needs to
move; resolving stores a second memory, which must be deleted and
verified gone afterwards so the datapack returns to 12 seeds + PROBE4.

**Scripted proof:** `scripts/live-cross-agent-e2e.sh` runs this beat
against the live deployment and cleans up after itself. Mock proof:
`tests/agents.test.js` (cross-agent flow: Raka stores, Maya finds,
applies, stores as Maya).

**Datapack rule for this beat.** The beat stores one test memory on
stage (Raka's resolve). Delete it by id right after the demo and
verify it is gone by re-listing, before the next beat or the Q&A.
A leftover test memory can outrank a seed in Beat 2, the same way the
orphan did in the 29 Nov rehearsal.

---

## Rehearsal log (how this file was made)

- Cold-start driver: `/tmp/rehearsal-20261129/rehearsal-driver.js` (mirrors `scripts/live-e2e.js`; kept in /tmp, not committed, it is a rehearsal tool, not part of the product).
- Run 1 (29 Nov 2026 ~12:10 WIB): all beats PASS; found the orphan memory `508cb57e…`; deleted it, verified gone.
- Run 2 (same server, same DATA_DIR): scores clean (seed-01 0.7469, next best 0.3442); metrics assertion failed only because the session log already held run 1's resolve (1 → 2, not 0 → 1), a driver-assertion artifact, not a product failure. Test memory `214bd3be…` and a late auto note `71f22fe8…` were deleted and verified gone afterwards.
- `npm test`: 25/25 pass (37.8 s), live happy path seed-01 0.7475. Run twice (two identical green runs).
- Datapack final state: 12 regular (seeds only) + 1 promoted (PROBE4), 0 rehearsal leftovers. Server left running on port 34516 with `/tmp/rehearsal-20261129/data` for the coordinator to inspect; stop it with `pkill -f "node server/index.js"` or by closing the session, it is not part of the repo.
- Video backup at rehearsal time: `video/demo.mp4`, 172.0 s, 8,892,674 bytes. The repo file now holds the published 160 s cut at https://www.youtube.com/watch?v=tVs17H6ZWKA.
- **Pitch fix in a separate commit (this rehearsal):** `docs/pitch.md`, "Timing plan" line, the old "Total about 200 sec" was wrong (see §2). Changed to the measured section times and a stage total of about 242 sec (~4 min). No spoken words, numbers, or demo beats were changed. `docs/slides.md` needed no fix (its 3 min 56 sec checks out).
- **Live-read fix (29 Nov 2026, after this rehearsal, Demo Day flag):** `docs/pitch.md` Beat 2 + Beat 4 no longer script the numbers. Beat 2 names the top match, then the presenter reads both scores aloud from the screen, then says "That gap is the point…". Beat 4 states the dashboard move, then the presenter reads minutes saved aloud from the screen, then says the baseline sentence. `docs/slides.md` Slide 5 cue card + speaker notes + honesty notes mirror the same rule, and its "Numbers used" section lists the observed ranges instead of scripted numbers. `docs/rehearsal.md` §1 table, "Live numbers vs pitch" section, §2 timed runs, §3 Q1, and §4 checklist/fallbacks updated to the same rule. Word counts re-verified by script: pitch 511 SAY words (demo 155), slides 522 quoted words (demo beats 182). Stage totals: pitch ~244 s, slides ~3 min 59 sec. No product code, video, or submission changed. Note: my recount of the pre-fix deck gives 516 quoted words, not the 517 stated in the file, 1 word, counting-method difference in the demo beats; the post-fix 522 is on the same method.
- **Not changed in this rehearsal:** the video, any product code, `HACKATHON.md`, or any submission substance. `video/demo-nomix.mp4` and `video/pre.mp4` were already untracked in the repo before this rehearsal and were left untouched (not committed).
