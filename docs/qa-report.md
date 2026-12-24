# QA report, already-solved, recorded run (polish and freeze)


> Current status note: this is a dated QA record. Current proof is in README Verified numbers: npm test 107 pass, 0 fail, 1 skip, and Playwright mock QA 90/90, including sandbox isolation and decision packet read-back. Hosted state now includes three genuine tester resolutions from one tester beside the 12 demo seeds: 3 resolved, 1 from memory, 2 fresh, 33% reuse, 6.8 minutes saved.
**Date:** 29 Nov 2026
**Repo:** https://github.com/andiPangeranm142/already-solved
**Scope:** repair round 1 of 2. An independent reviewer returned verdict FIX with 7 findings (F1-F7) on the recorded run build (HEAD `208bdb3`). All 7 are fixed below and the whole product was retested from the start, `npm test`, a live happy-path re-verification, and the Playwright end-to-end run, not only the changed parts.

**Verdict: PASS.** All retests green. recorded run is frozen at the commit recorded at the end of this report.

## Reviewer baseline (honored, not re-litigated)

The reviewer verified live: `npm test` 25/25, live happy path, Playwright 14/14, scrollWidth 390, 0 console errors, repo HEAD `208bdb3`, 0 key hits, no Indonesian. All 6 Must features met; Should 7 partial (promote mock-only), Should 8 partial (conversation log, see F1), Should 9 met.

## Findings and fixes

### F1, P1, Conversation log needs polling/refresh

**Finding:** `toggleConversationLog` did a single `conversation_get` on toggle; after sending a reply the first click showed "No messages yet" because Meko writes the turn asynchronously (~25-35s).

**Fix, `public/app.js:420-545`:**
- `toggleConversationLog` now shows a visible waiting state ("Waiting for Meko to write the turn… Meko writes conversation turns in the background, so a turn can take about 30 seconds to show up here. This log checks again every 5 seconds for up to 45 seconds.") and starts `scheduleConversationPoll`, which re-reads the conversation every 5s until `messages.length > 0`, capped at 45s from the first poll. The honest ~30s copy is kept.
- A **Refresh** button is rendered in the log header (`renderConversationLog`, `app.js:445`) and wired through the delegated click handler (`app.js:753`, `data-action="refresh-conversation"` → `refreshConversationLog`, `app.js:492`); it re-reads once and restarts polling if the log is still empty.
- Polling stops when the log is closed, when the ticket changes (`renderTicketDetail` calls `stopConversationPolling`), or when a fetch errors (error state shown, no retry loop).

**Verified:** Playwright opened the log immediately after sending a reply, waiting state seen, turn appeared **7.9s** after opening, with **no manual re-toggle**; the Refresh button then re-read the log and kept the turn visible. See "Playwright end-to-end" below.

### F2, P2, Hide the PROBE4 artifact from the Memories list

**Finding:** promoted probe memory `e3297df2-313f-46fd-a9f0-ce22661d1707` ("PROBE4 CORRECTED TEXT", metadata `{}`, promoted) rendered in the Memories list with empty trace fields. It is undeletable via any Meko API and never surfaces as a fix (search never returns promoted memories).

**Fix, `server/index.js:443-467` (`handleListMemories`):** listed rows are now dropped when their parsed trace has no `fix` (`.filter((m) => m.trace && m.trace.fix)`). The 12 seeds and all real resolutions carry a fix; the probe does not. Only the list needs the rule; search already excludes it.

**Verified:** cold `curl /api/memories` returns `total: 12` (the 12 seeds), `rawTotal: 13`, `regularTotal: 12`, `promotedTotal: 1`, **PROBE4 absent**, zero fix-less rows. Playwright memories view shows **13 items** (12 seeds + the new resolution) with no PROBE4 text.

### F3, P2, Correct the conversation-cleanup claim and verify deletes

**Finding:** `conversation_delete` returns `{"status":"deleted"}` but message-bearing conversations persist in Meko (reviewer: two conversations still listed 10+ minutes after successful deletes). Meko-side behavior, not a code bug.

**Fix:**
- `tests/happy-path.test.js:375-404` (live layer cleanup), `qa/playwright-e2e.js:296-326` (finally cleanup), `scripts/live-e2e.js:113-148` (cleanup): after the deletes, each script **re-lists conversations** (`listConversations(100)`) and logs which requested ids are still listed, and **verifies the test memory is gone** by re-listing enriched memories (asserted in the test and live-E2E; recorded as a failure in QA if still present). The memory verification runs before the cleanup conversation is deleted, so the re-list uses a live conversation id.
- `build/phase-8-notes.md` and `README.md`: cleanup sentences now cover **memories only** (verified clean) and `conversation_delete` unreliability is listed as a known Meko limit in both files (README "Honest limits", phase-8-notes "Known Meko limits").

**Verified:** all three runs re-listed and reported leftovers instead of assuming success:
- `npm test` live happy path: requested `9c573569927e493b9a712e752f040a74`, `4b87f8f3e29e4f5698a8a77f4d9660ff`; still listed: `9c573569927e493b9a712e752f040a74`. Test memory verified deleted: true.
- live-E2E: requested 3 conversations; still listed: `231769c3153c408b8665bbf0c64d12e7` (the ticket conversation). Test memory verified deleted: true.
- Playwright QA: requested `7e29cbf50fe54286a7acad71e2ed7b23`, `f0db2a6b1bec42b2a62e660d968e9475`; still listed: `7e29cbf50fe54286a7acad71e2ed7b23`. Test memory verified deleted: true.

The pattern is consistent: the ticket conversation (which carries the sent turn) survives the delete; housekeeping/cleanup conversations usually do not. Leftover test conversations are empty trace records; they do not affect the product or the datapack counts.

### F4, P3, Metrics vs Memories count gap

**Finding:** `/api/metrics` reports `memories: 16` (raw Meko regular total, includes auto-extracted notes) while `/api/memories` reports `total: 15` (filtered resolutions).

**Fix, relabelling only (the metrics endpoint was NOT slowed down with enrichment):**
- `public/index.html:148`: dashboard row now reads **"Memories in Meko (including Meko's auto notes)"**.
- `public/index.html:23`: top-bar count tooltip now reads "Memories in Meko, including Meko's auto-extracted notes".
- `README.md` auto-notes bullet and `build/phase-8-notes.md` now name the new label. The filtered resolution count remains the Memories-list total.

**Verified:** dashboard screenshot shows "Memories in Meko (including Meko's auto notes), 15" (raw Meko total at that moment: 12 seeds + 1 promoted probe + 1 QA resolution + 1 auto-extracted note).

### F5, P3, Memories list is slow (~6-10s per tab switch)

**Finding:** `curl /api/memories` took 5.8s; the UI blanked to "Loading memories…" on every switch. The enrichment is already parallelized (`Promise.all`); the latency is Meko-side per-call latency.

**Fix, `server/index.js:184-186, 443-447, 579` + `public/app.js:584, 769`:**
- Server-side cache of the finished enriched list, TTL **60s** (`MEMORIES_CACHE_TTL_MS`). Invalidated on resolve (`:410`), promote (`:426`), memory correction (`:474`), and seed (`:538`).
- Manual Refresh bypasses the cache: `GET /api/memories?refresh=1` (`:579`); the frontend Refresh button calls `loadMemories(true)` (`app.js:584`), while a plain view switch reads the cache when fresh.

**Verified (curl, same server):** cold 4.27s → cached 0.0018s and 0.0014s → `?refresh=1` 2.10s (slow path again, proving the bypass works). Playwright: first memories visit 5.3s (cold) → second visit **0.1s** (cached) → manual Refresh 1.8s (bypassed, still renders).

### F6, P3, Timeline spine has no motion

**Finding:** `public/styles.css:196-212` had no animation on `.spine li`; the design system requires the spine nodes to draw in sequence (200ms/node) as the one motion moment.

**Fix, `public/styles.css:196-202` + `public/app.js:264`:**
- `.spine li` gets `animation: spine-in 300ms ease both; animation-delay: calc(var(--spine-i, 0) * 200ms)` with `@keyframes spine-in` (fade + 4px rise). `renderTrace` sets `--spine-i` per node index.
- Fully disabled under `prefers-reduced-motion`: the existing block (`styles.css:277-281`) already kills all animations, and `.spine li { animation: none; }` is now stated explicitly there too.

**Verified:** headless check on a live ticket with 3 trace steps, computed styles `animation-name: spine-in`, delays **0s / 0.2s / 0.4s** (200ms stagger). Under emulated `prefers-reduced-motion: reduce`, the node reports `animation-name: none`, `duration: 0s`. Screenshot of the trace section shows the spine nodes present (vertical line, ink dots for intake/conversation, terracotta dot for the memory-search step). Animation is a progressive enhancement; the headless capture shows the final state, which is expected.

### F7, P3, Document the token-extraction step

**Finding:** the mode-600 key file is an 11-line note, not a bare key; exporting the whole file as `MEKO_API_KEY` fails the live test (em dash breaks the Authorization header).

**Fix, documented, no second copy of the key created:**
- `build/phase-8-notes.md` (new section "Meko key file: extract the bare token first"): the full extraction command with the real path.
- `README.md` test section: the same step with a `$KEY_FILE` placeholder, so the public repo carries the pattern without a local path:
  `MEKO_API_KEY=$(grep -o 'mko_tkn_[A-Za-z0-9]*' "$KEY_FILE")`

**Verified:** every live run in this round (`npm test`, live-E2E, Playwright QA) used the extracted token; all connected first try. No key value appears in any file (repo grep for `mko_tkn` finds only the documented pattern).

## Full retest results

### 1. `npm test`, 25/25 pass, 0 fail, 0 skipped

```
✔ happy path against mock Meko: intake to stored resolution
✔ live happy path against real Meko (35.2s)
✔ adapter contract tests (10) + metrics tests (11), all pass
ℹ tests 25, pass 25, fail 0, skipped 0
```

Live happy path (real Meko): seed-01 relevance **0.7469928710706286**, stored memory `48e8d2bb-71bc-4d83-9232-62ed6a2d24ef`, auto-extracted note `fe3fec77-d0b1-4dad-86b8-61ee8909f7c1` deleted, test memory verified deleted: true. Conversation leftover reported (see F3).

### 2. Live happy-path re-verification (`scripts/live-e2e.js`, server on:34515, fresh temp data dir)

- Health: `meko=connected`, datapack `meko_default_datapack`.
- Ticket `tkt-mx1983fy4aca04` → search: 5 matches; seed-01 relevance **0.7364829981639842** (next best 0.3255).
- Draft contains the stored fix ("SameSite"); draft edited; reply sent: true.
- Resolve: stored memory `a9743526-de81-474d-bf13-c00324ff6005`, handleMinutes 0, **minutesSaved 7**.
- New memory listed in `/api/memories`: true. Metrics 0 → totalResolved 1 / memoryResolved 1 / reuseRate 1 / minutesSaved 7.
- Second identical ticket finds the new memory: true (5 matches).
- Dashboard hand-checked against `data/sessions.json`: the log holds exactly one entry (`ticketId tkt-mx1983fy4aca04`, `handleMinutes 0`, `fromMemory true`, `memoryId a9743526-…`) and `/api/metrics` reports `totalResolved 1, memoryResolved 1, reuseRate 1, reuseRatePercent 100, minutesSaved 7, avgHandleMinutes 0`, consistent.
- Cleanup: test memory + auto note `d5ecb366-0438-4a5c-b627-7b81a1b20e5c` deleted, memory verified deleted: true; conversation leftover reported (see F3).
- **LIVE E2E: PASS.**

### 3. Playwright end-to-end (`qa/playwright-e2e.js`), 22/22 checks PASS

Desktop 1280px (18): page loads; seed from UI (0 stored, 12 already in memory); search finds a past fix; seeded match labelled Demo data; apply fills the draft; reply sent; **F1, turn appeared 7.9s after opening the log, waiting state seen: true**; **F1, Refresh button works**; resolve form prefilled; resolve stores; "Solved from memory" stamp shows; dashboard reuse rate 100%, memoryResolved 1; memories list renders; **F2, PROBE4 hidden (items=13)**; **F2, 12 seeds + new resolution present (items=13)**; **F5, second visit 0.1s vs 5.3s first visit**; **F5, Refresh bypass 1.8s, still renders**; test memory id captured (`a458226c-34d1-44a8-a2fc-06325e085efc`).

Mobile 390px (3): scrollWidth **390** on the queue, on an open ticket, and on the dashboard.

Console errors: **0** across desktop + mobile.

Cleanup: auto note `31720303-5124-4213-bd2a-7e7c36cf6890` deleted, test memory verified deleted: true; conversation leftover reported (see F3).

Screenshots (fresh, `qa/screenshots/`): `desktop-ticket.png`, `desktop-dashboard.png`, `desktop-memories.png`, `mobile-queue.png`, `mobile-ticket.png`, `mobile-dashboard.png`. Screenshot review: dashboard shows the F4 label ("Memories in Meko (including Meko's auto notes), 15"); ticket view shows the applied fix, the "Solved from memory" stamp, and the Demo data badge; no layout defects at either viewport.

## Datapack final state (verified by the cleanups' re-lists)

- Regular memories: 12, exactly the 12 labelled demo resolutions (seed-01 … seed-12). No test-only memories remain.
- Promoted memories: 1, `e3297df2-313f-46fd-a9f0-ce22661d1707` ("PROBE4 CORRECTED TEXT", undeletable probe artifact). Hidden from the Memories list by the F2 rule; never returned by search.
- Test conversations: deletion requested for all; Meko keeps listing the message-bearing ticket conversations (known limit, see below). They are empty trace records.

## Remaining known limitations

- **Undeletable probe memory.** `e3297df2-313f-46fd-a9f0-ce22661d1707` ("PROBE4 CORRECTED TEXT") cannot be deleted via any Meko API (`memory_delete_by_id` → `memory_is_promoted`; `knowledgebase_delete_document` → NOT_FOUND). It is hidden from the Memories list (F2) and never appears in search results. It still counts in the raw "Memories in Meko (including Meko's auto notes)" total, which is Meko's own count.
- **`conversation_delete` is unreliable (Meko-side).** Returns `{"status":"deleted"}` while the conversation stays listed, observed in all three cleanups this round (the ticket conversation persisted each time; housekeeping conversations usually did not). Cleanup verifies memories only and reports conversation leftovers. Not a code bug; nothing further can be done from this side.
- **F1 poll cap (45s).** If Meko takes longer than 45s to write a turn, the log stops polling and shows the "no messages yet" copy with the Refresh button. Observed writes were 7.9s (QA run) and ~25-35s (earlier runs), so the cap has headroom, but a very slow write still needs one manual Refresh.
- **Minutes-saved is sensitive to demo speed (reviewer observation).** The formula is per spec and disclosed (7-minute baseline, per-ticket savings clamped at zero), but scripted resolves are fast: the live-E2E resolve took 0 minutes of handle time and showed 7 minutes saved; the QA resolve took 0.2 minutes and showed 6.8 minutes saved, for seconds of actual work. **recorded run must pace resolves realistically or have the narrator note the 7-minute baseline**, so the demo does not over-claim.
- **Promote is one-way and permanent** (unchanged from recorded run): a promoted memory cannot be deleted. The live tests deliberately do not promote their throwaway memories; promote is covered by the mock happy path only.
- **Memories-list cache staleness (up to 60s).** A resolve/promote/correction/seed invalidates the cache immediately, but an external change (another desk, direct Meko use) can take up to 60s to appear unless Refresh is pressed.

## Repo hygiene

- No Indonesian anywhere in the project. No API key in any file (the only `mko_tkn` hit is the documented grep pattern in README.md). `data/` and `.env` never created in the repo. No second copy of the key was made.
- recorded run commit: see `git log` (pushed to `main` on https://github.com/andiPangeranm142/already-solved; no force-push).

Current package note: the sandbox agent resolver searches memory, product knowledge, and past conversations first, applies only a verified fix at relevance 0.50 or higher with a safe margin, drafts the reply, and sends the resolution to human approval. Weak or ambiguous context escalates to a person. A configured OpenAI-compatible model can draft from cited context; without one, the deterministic fallback runs and is labelled as not an LLM. Instruction-like text in tickets or retrieved context is treated as data and stripped from drafting. Only approved fixes become searchable shared learning or move metrics. Four product runbooks ingest idempotently into Meko knowledge; passages are reading context and cannot be applied as verified fixes. The reproducible local benchmark compares memory-first with a no-memory baseline on 24 labelled cases: memory-first is correct on 23 of 24, resolves 13 to approval, and holds 1 wrong fix in approval; the baseline resolves 0 and is correct on 12 of 24 by escalating. Benchmark rows stay separate from hosted tester metrics. Current proof is npm test 107 pass, 1 skip, and Playwright mock QA 90/90. The public video at https://www.youtube.com/watch?v=YhAnc5_Qb_o runs 3 minutes 13 seconds and shows the agent resolver, human approval, labelled product knowledge, benchmark panel, sandbox, and decision packet artifacts. Direct Postgres is not claimed: Meko documents AMP Postgres databases in a datapack, memory and conversations are not exposed as user-facing tables, and no AMP database has been created for this desk.
