# already-solved

**Solve it once. Never solve it twice.**

already-solved is a memory-first support desk for [ContextCon 2027](https://www.hackerearth.com/lp/challenges/contextcon) (YugabyteDB via HackerEarth; submission deadline 17 Jan 2027, 11:59 PM PT; the dashboard edit cutoff is earlier, so edits stop by 18 Jan 2027, 00:30 WIB; $10,000 in cash prizes). Support teams solve the same issue over and over because the fix that worked last month lives in one agent's head, in a closed ticket, or nowhere. already-solved turns every human-approved resolution into shared team memory in [Meko](https://mekodata.ai), with its full decision trace. When a matching ticket arrives, one context search reads memory, product knowledge, and past conversations with labelled sources. The agent starts from a verified fix that worked, adapts it, resolves, and sends the new fix to a human approval queue before it becomes shared learning. A repeated issue is solved from memory, not from scratch. It is built for a support lead with a team of 3 to 50 agents, starting with the 3 to 10 agent beachhead.


## Agent resolver and benchmark

In the sandbox, **Let the agent resolve** runs the whole loop: context search across memory, product knowledge, and past conversations; a verified-fix gate at relevance 0.50 with a safe margin over the next different fix; draft reply; send; resolve into the human approval queue. Weak, ambiguous, or reading-only context escalates to a person with a holding draft. Instruction-like text inside a ticket or retrieved passage is treated as untrusted data, stripped from drafting, and recorded on the trace. Hosted evidence tickets are refused by the agent endpoint.

The resolver is provider agnostic. Set `AGENT_MODEL_BASE_URL`, `AGENT_MODEL_API_KEY`, and `AGENT_MODEL` on the server to use an OpenAI-compatible model; its JSON output must cite supplied source ids or it is rejected, and reported token usage comes only from that provider response. With no model configured, a deterministic resolver drafts from the verified fix and is labelled everywhere as not an LLM. Meko WorkbenchLM is portal chat for a signed-in user, not an application API this desk can call, so it is not claimed as the resolver model.

The benchmark is reproducible with `node scripts/benchmark.js --write docs/benchmark-results.json`. On 24 labelled local cases (12 repeat, 10 novel, 2 injection), memory-first is correct on 23 of 24, resolves 13 cases to approval, escalates 11, and holds 1 wrong fix in the approval queue for a wrong-fix rate of 4.2%. The no-memory baseline resolves 0, escalates all 24, and is correct on 12 of 24. Average steps are 5.083 for memory-first and 3 for the baseline; average retrieved context is 1352.375 estimated tokens; repeat answer consistency is 1.0 across 12 measured cases. Runtime is measured locally per case and human handle minutes are not simulated. Raw rows live in [docs/benchmark-results.json](docs/benchmark-results.json), method and limits in [docs/benchmark.md](docs/benchmark.md), and benchmark numbers never move hosted tester metrics.

Direct Postgres is not claimed. Meko documents AMP Postgres databases inside a datapack, with owner creation, a one-time password, and an allow-listed endpoint; conversation history and memory are not exposed as user-facing tables. No AMP database has been created for this desk. The honest live step, if approved, is to create the AMP database, store its password only in server environment secrets, allow-list the deploy egress, and add a read-only benchmark ledger query. Until then, Postgres stays unused.

## Judging Highlights

### Use of Meko - 30%

The memory loop runs through Meko tools: intake opens a Meko conversation (`conversation_create`), search runs `context_search` across memory, the knowledge base, and past conversations (with `memory_search` plus `knowledgebase_search` as fallback), apply reads a verified stored fix, send logs the turn with `conversation_add_message`, resolve sends the fix to the approval queue, approval stores the full trace with `memory_add` for hosted evidence and a decision packet with `artifact_put`, promote moves a proven approved memory to shared knowledge with `memory_promote`, and an operator correction uses `memory_update`. Product runbooks live in [docs/product-knowledge](docs/product-knowledge) and ingest idempotently with `scripts/ingest-knowledge.js`; identical bytes return already uploaded and create no copy. Product knowledge and conversation passages are labelled reading context and cannot be applied as verified fixes. Drafting, conflict detection, metrics, and the ticket spine run in this server and its ticket store. The adapter is [server/lib/meko.js](server/lib/meko.js): direct HTTPS JSON-RPC to the Meko MCP server (57 tools found), with SSE parsing, a bounded request timeout, and detection of validation errors hidden in HTTP-200 text responses. The frontend never sees the API key; the server holds it and exposes REST endpoints only. Live proof: the happy path ran against real Meko in `npm test` and in `scripts/live-e2e.js` - seed-01 matched at relevance 0.747 in the test run and 0.736 in the live-E2E run, the resolve stored a new memory, and a second identical ticket found that new memory ([docs/qa-report.md](docs/qa-report.md), "Full retest results"). Remove Meko and there is no product: no search, no stored fix, no trace. Two desk agents share that one datapack: Raka and Maya have separate queues, but every resolution either of them stores lands in the same shared memory with the storing agent recorded in its metadata, so the other agent finds it, sees "Stored by Raka", and the trace records the cross-agent reuse ([docs/two-agents.md](docs/two-agents.md)). That is collective memory you can watch happen.

Learning is measured from outcomes the desk can prove. When an applied fix resolves a ticket, that memory earns a proven-reuse count. Each proven reuse adds 0.03 to its evidence rank, capped at 0.09. When a person resolves a conflict, the kept and set-aside fixes are recorded; a set-aside fix loses 0.04, capped at 0.08. Relevance stays on the card beside the adjusted rank, so the change is visible and bounded ([server/lib/learning.js](server/lib/learning.js)). Promoted resolutions leave `memory_search`, so search also reads shared knowledge back from the promoted list, scores the issue text locally, and labels those matches as shared knowledge. Promote itself stays operator-only because it is permanent, and only an approved fix can be promoted or become hosted evidence. Decision packet artifacts are used; direct Postgres access is not. Ticket and session state live in Netlify Blobs when hosted, or local JSON when run locally.

### Impact and usefulness - 25%

Reuse rate and minutes saved are computed from the desk's own session log, never typed in. The dashboard also compares first-time and repeat resolutions with measured handle time, recorded trace steps, estimated retrieved context tokens (four characters per token, labelled as an estimate because model usage is reported only when a configured model actually runs), and answer consistency between the applied fix and the approved resolution fix. Older hosted sessions without those fields show n/a with measured counts, never invented values. The math is in [server/lib/metrics.js](server/lib/metrics.js): reuse rate is tickets resolved from memory divided by tickets resolved, and minutes saved per memory-resolved ticket is `max(0, 7 - handle minutes)`, where handle time runs from ticket intake to resolve. The dashboard hand-check in [docs/qa-report.md](docs/qa-report.md) confirmed the numbers match the log entry by entry (live-E2E: 0 resolved before, then 1 resolved, 1 from memory, 100% reuse, 7 minutes saved). The problem it answers is measured, not assumed: repeat contact within 7 days runs 8.7% for human-resolved and 11.3% for AI-resolved conversations, and cross-industry median handle time is about 7 minutes ([source](https://doitify.com/planning/kpi-examples-customer-support/)). The 7-minute baseline in the formula is that median, stated on the dashboard itself.

One real tester, Maskur Ramadhan, has used the hosted desk in three sessions. In the first session on 10 Dec 2026, he opened a genuine Safari checkout ticket, the desk matched the stored Safari fix at relevance 0.66, and the ticket resolved from memory in under one minute. In the second session on 21 to 22 Dec 2026, the same tester opened a genuine sync ticket, the best match scored only 0.35 and did not fit, so no past fix was applied and the ticket was solved fresh. In the third session on 22 Dec 2026, he opened a genuine billing ticket about a free workspace entering a paid trial, the best match scored 0.34 and was marked weak, the no-strong-match notice was immediately clear to him, and he solved it fresh. The hosted dashboard now shows 3 resolved tickets, 1 from memory and 2 fresh, 33% reuse, 6.8 minutes saved, and 1.2 minutes average handle time. That is one tester across three sessions, not a real-team pilot, and one more unique tester is still needed. Matches below the 0.50 relevance threshold are marked as weak matches, and applying one now takes an explicit two-step override that is recorded on the decision trace with its score. Maskur Ramadhan said: "Penanda weak match sekarang langsung jelas dan membuat saya berani menyelesaikan tiket sebagai masalah baru tanpa takut salah menerapkan fix lama."

### Technical execution - 20%

One command (`npm start`), one required environment variable (`MEKO_API_KEY`), no framework, and the local server core uses Node built-ins; the hosted Netlify function also uses `@netlify/blobs` for the shared ticket store (see [Quick start](#quick-start)). Tests: `npm test` passes 107 of 108 (0 fail, 1 skipped: the live happy path, which runs only when a Meko key is provided). That live happy path is also recorded against real Meko in [docs/qa-report.md](docs/qa-report.md). Playwright mock end-to-end passes 90/90 at desktop 1280px and mobile 390px, with scrollWidth exactly 390 and 0 app console errors outside two injected error-state responses. A live read-only Playwright pass also rendered the hosted queue, dashboard, memories, and mobile views without writing to Meko; the host-injected Netlify HUD script is blocked by the app CSP and appears in the browser console, so live console output is not claimed as zero. The limits are stated honestly in [Honest limits](#honest-limits), including the Meko-side quirks found live (promote is one-way, conversation deletes are unreliable, turns arrive late).

### Innovation - 15%

Decision-trace memory plus a Show Your Work spine. Each resolution is stored as a structured trace (symptoms, diagnosis, fix, verification, outcome), not as a flat note, and the ticket view renders every agent action as a vertical spine with the Meko memory id on each step ([public/app.js](public/app.js), `renderTrace`; [server/index.js](server/index.js), `traceStep`). No rival in the market check publishes decision-trace memory or a per-ticket reasoning view as a product feature. The spine draws in sequence (240ms per node, 40ms stagger) and turns off under `prefers-reduced-motion` ([docs/qa-report.md](docs/qa-report.md), F6).

### Presentation - 10%

The public demo video is https://www.youtube.com/watch?v=tVs17H6ZWKA (2:59). It shows the recall board desk, approval queue, labelled context search across memory, product knowledge, and past conversations, first-time versus repeat metrics, the per-session sandbox, decision packet artifacts, and hosted proof at 3 resolved tickets, 1 from memory and 2 fresh, 33% reuse, and 6.8 minutes saved. Tester evidence is one tester, Maskur Ramadhan, across three sessions, with one more unique tester still needed. The agent resolver and benchmark in this package postdate that video, so the final publish package requires a rerender that shows the agent resolving a strong match into approval, escalating a weak or injection ticket, and the benchmark panel. Current proof is 107 tests passing with 1 skip and Playwright mock QA 90/90. Hosted decision packets start at 0 because the recorded tester resolutions predate packets, artifacts can expire, and direct Postgres is not claimed. Storyboard and script live in [docs/storyboard.md](docs/storyboard.md) and [docs/video-script.md](docs/video-script.md). Rehearsal notes live in [docs/rehearsal.md](docs/rehearsal.md).

## Ready now / Proof

| Capability | Status | Evidence |
|---|---|---|
| Open a ticket, with a Meko trace conversation created on intake | Working | [server/index.js](server/index.js) (`handleCreateTicket`); mock + live happy path in [tests/happy-path.test.js](tests/happy-path.test.js) |
| Search shared memory for past fixes, with relevance scores | Working | [server/lib/meko.js](server/lib/meko.js) (`searchMemory`); live seed-01 relevance 0.747 / 0.736 ([docs/qa-report.md](docs/qa-report.md)) |
| Apply a stored fix to a draft reply, then edit the draft | Working | [server/index.js](server/index.js) (`handleApply`, `handleDraft`); Playwright: apply fills the draft ([docs/qa-report.md](docs/qa-report.md)) |
| Send the reply and log the turn with its reasoning to Meko | Working | [server/index.js](server/index.js) (`handleSendReply`); turn appeared in the log 7.9s after opening it in QA ([docs/qa-report.md](docs/qa-report.md), F1) |
| Resolve and store the full trace as a new Meko memory | Working | [server/index.js](server/index.js) (`handleResolve`); live-E2E stored memory `a9743526-de81-474d-bf13-c00324ff6005` ([docs/qa-report.md](docs/qa-report.md)) |
| A second identical ticket finds the newly stored memory | Working | Live-E2E: second ticket found the new memory, 5 matches ([docs/qa-report.md](docs/qa-report.md)) |
| Two agents share one datapack, with cross-agent reuse visible | Working | Raka (billing, checkout, accounts) and Maya (technical, sync, integrations) have separate queues (`GET /api/tickets?agent=`); both read and write the same `meko_default_datapack`. Every stored resolution records its agent in Meko metadata (`agentId`, `agentName`); a match stored by the other agent shows "Stored by Raka" plus a "Cross-agent reuse" badge, and applying it writes a `cross-agent-reuse` step on the trace ([server/lib/agents.js](server/lib/agents.js); [docs/two-agents.md](docs/two-agents.md)). Mock proof in [tests/agents.test.js](tests/agents.test.js); live proof script `scripts/live-cross-agent-e2e.sh`, run against the deployed site: Maya found the fix Raka stored and the trace recorded `cross-agent-reuse` |
| Conflict detection: disagreeing fixes for the same issue surface as a group to pick from | Working | Every stored resolution carries an issue fingerprint in Meko metadata (`issueTokens`, `issueFingerprint`); a search groups matches about the same issue (Dice >= 0.5) with different fixes (fix Jaccard < 0.5) into a conflict panel. A group only surfaces when it is relevant to the current ticket: its best member must score >= 0.5 and >= 0.6x the search's top score, so an unrelated ticket never shows the panel even when both disagreeing memories are among the five stored resolutions shown after filtering auto-notes from a wider candidate set (measured live 6 Dec 2026: SSO memories 0.33/0.32 vs a 0.75 top seed stay hidden; 0.84/0.43 on an SSO ticket show). "Use this fix" applies the chosen fix and writes a `conflict-resolved` trace step naming the kept and set-aside memories; "Not a conflict" dismisses the group for the ticket ([server/lib/conflicts.js](server/lib/conflicts.js); [docs/conflicts.md](docs/conflicts.md)). Mock proof in [tests/conflicts.test.js](tests/conflicts.test.js); live proof script `scripts/live-conflict-e2e.sh` |
| Measured learning loop: proven reuse and conflict outcomes adjust evidence rank | Working | [server/lib/learning.js](server/lib/learning.js); proven reuse adds 0.03 capped at 0.09, a conflict set-aside subtracts 0.04 capped at 0.08, relevance stays visible. Unit proof in [tests/learning.test.js](tests/learning.test.js); mock QA proves the dashboard count and rank adjustment |
| Human approval queue before shared learning | Working | Resolve enters pending; approve, edit and approve, or reject in the ticket. Pending and rejected fixes are not searchable and do not move metrics. Sandbox review is labelled support lead in your sandbox; hosted approval is operator-only. Proof in [tests/approval-knowledge-metrics.test.js](tests/approval-knowledge-metrics.test.js) and Playwright mock QA |
| Product knowledge ingestion and labelled context search | Working locally, live ingestion pending publish approval | Four runbooks in [docs/product-knowledge](docs/product-knowledge); `node scripts/ingest-knowledge.js --dry-run` lists hashes with no network call. Search uses `context_search` buckets with source labels; knowledge and conversation passages cannot be applied. Mock proof covers upload, status, and idempotent already-uploaded handling |
| First-time versus repeat metrics | Working | Dashboard comparison from session log: handle minutes, recorded steps, estimated retrieved context tokens, consistency, measured counts. Legacy hosted rows show n/a where fields were never recorded |
| Shared knowledge read-back during search | Working | Promoted resolutions are read from the promoted list, scored against the ticket issue, merged with memory matches, and labelled Shared knowledge. Mock QA promotes a resolution, then finds it again through search |
| Conversation log per ticket, with polling while Meko writes the turn | Working | [public/app.js](public/app.js) (`toggleConversationLog`, 5s poll, 45s cap, Refresh button); [server/index.js](server/index.js) (`handleGetConversation`) |
| Correct a stored memory through the operator endpoint, with the correction on the ticket trace | Working | [server/index.js](server/index.js) (`handleUpdateMemory`); anonymous correction is refused, and the public demo shows stored memories read-only |
| Promote a proven memory to the datapack knowledge base | Partial | [server/index.js](server/index.js) (`handlePromote`); see [Feature status](#feature-status) |
| Memory health dashboard: reuse rate, minutes saved, computed from the session log | Working | [server/lib/metrics.js](server/lib/metrics.js); hand-checked against `data/sessions.json` in live-E2E ([docs/qa-report.md](docs/qa-report.md)) |
| Memories list (stored resolutions only), with a 10-minute stale-while-revalidate cache and Refresh bypass | Working | [server/index.js](server/index.js) (`handleListMemories`); cold 4.27s, cached 0.0018s, Refresh 2.10s ([docs/qa-report.md](docs/qa-report.md), F5) |
| Health check: server plus Meko connection and datapack | Working | [server/index.js](server/index.js) (`handleHealth`); live-E2E: `meko=connected`, datapack `meko_default_datapack` |
| Seed 12 labelled demo resolutions, idempotent | Working | [server/lib/seed-data.js](server/lib/seed-data.js); [server/index.js](server/index.js) (`handleSeedDemo`); clean-run check: 0 created, 12 skipped |

## Feature status

### Working

The core loop is working: intake, Meko memory search with scores, apply and adapt a past fix, decision-trace viewer, store the resolution back, memory health dashboard, conversation log, and operator correction of a stored memory. Full list with proof: see [Ready now / Proof](#ready-now--proof). The desk also runs two agents (Raka and Maya) on one shared datapack, with per-agent queues and visible cross-agent reuse - the demo desk shows two agents to prove collective memory; the pricing tiers still start at 1 agent on Free (see [docs/pitch.md](docs/pitch.md)). When the two agents store disagreeing fixes for the same issue, conflict detection surfaces the disagreement as a group and asks which fix stands, recording the choice on the trace ([docs/conflicts.md](docs/conflicts.md)).

### Partial

- **Promote** (`POST /api/tickets/:id/promote`, `memory_promote` in [server/lib/meko.js](server/lib/meko.js)). `memory_promote` itself was verified live during adapter probing (it returns `inserted_ids`). The public demo deliberately has no Promote button, and the endpoint is operator-only and closed unless an operator token is configured, because promote is one-way and permanent (see [Honest limits](#honest-limits)). Live test and QA runs therefore do not promote throwaway memories. The guarded flow is covered by mock tests in [tests/happy-path.test.js](tests/happy-path.test.js) and [tests/security.test.js](tests/security.test.js).

### Not yet implemented

- Email ingestion, live chat widget, voice, multi-channel, SSO and roles, billing, multi-workspace, and model choice are out of scope by design, not missing. None of it is presented as a feature here.

## Quick start

One command and one required environment variable locally, with Node 20 or newer. The local server core uses Node built-ins (`http`, `fs`, `path`, `crypto`, `fetch`) and falls back to local JSON files when no Netlify Blobs context is present. [package.json](package.json) declares `@netlify/blobs` for the hosted shared ticket store; run `npm install` first if you want that hosted path or the Playwright QA script. Playwright is dev-only. `npm run qa` runs the mock end-to-end suite without touching live Meko; `npm run qa:live` is the explicit live-write path.

```bash
cp.env.example.env   # then put your Meko key in.env
npm start              # serves http://localhost:3000
```

Or without the file:

```bash
MEKO_API_KEY=<your-meko-key> npm start
```

Get a free Meko key at <https://docs.mekodata.ai> (Meko Cloud, free tier: 10 datapacks, 1,000 conversation turns; [source](https://docs.mekodata.ai/use-meko/datapacks/)). The key is read from the environment or `.env`, held server-side only, and never committed. The frontend never sees it. The desk uses the key's default datapack (`meko_default_datapack` in every run so far); set `MEKO_DATAPACK_ID` to use another one.

If your Meko key lives in a multi-line note rather than as a bare token, extract the token first - exporting the whole note breaks the `Authorization` header:

```bash
MEKO_API_KEY=$(grep -o 'mko_tkn_[A-Za-z0-9]*' "$KEY_FILE")
MEKO_API_KEY=$MEKO_API_KEY npm test
```

What a judge sees first on the hosted desk: a deep pine recall board with the headline "The fix is already in the building", a main menu for Demo, Dashboard, Memories, and Proof, the queue view with a health dot ("Memory connected" when Meko answers), an agent switcher (Raka and Maya, separate queues, one shared memory), and the resolved tester tickets in the Raka and Maya queues under Hosted evidence. The default queue is My sandbox, a per-session space where a visitor can create, search, apply, reply, and resolve without changing hosted evidence, hosted metrics, or shared memory. The 12 demo resolutions and the three tester resolutions are already stored. Seed loading is operator-only and idempotent: stored seeds are skipped, never duplicated. The hosted datapack currently shows 15 stored resolutions. Its raw Meko count is 18, including two conversation auto-notes and the hidden promoted probe record.

Tests:

```bash
npm test        # unit + adapter (mock Meko) + happy path (mock Meko)
npm run qa      # Playwright mock end-to-end, desktop + 390px, no live writes
npm run qa:live # Playwright against live Meko, explicit opt-in
```

`npm test` includes a live happy-path test that runs only when `MEKO_API_KEY` is set; it uses a unique marker per run and deletes the test-only memory it creates (verified gone by a re-list). The live QA script and the live-E2E script delete only their own marker memories and verify deletion by re-listing. Seeds and genuine stored resolutions, including the hosted tester resolution, are never cleanup targets. Conversation cleanup is best-effort only: `conversation_delete` reports success but Meko keeps listing deleted conversations (see [Honest limits](#honest-limits)).

## Architecture

```mermaid
flowchart LR
    Browser["Browser\nstatic frontend\npublic/index.html + styles.css + app.js"]
    Server["Node REST server\nserver/index.js\nno framework"]
    Meko["Meko MCP\nhttps://mcp.mekodata.ai/mcp\nHTTPS JSON-RPC, SSE\nmemories, conversations, traces"]
    Store["Ticket store\nNetlify Blobs when hosted\nlocal JSON files otherwise"]
    Browser --> Server
    Server --> Meko
    Server --> Store
```

Meko is the memory layer: stored memories and conversations live in the datapack, and each resolution memory carries its trace text. The per-ticket action spine lives with the ticket. Tickets and the session log live in Netlify Blobs in the hosted demo, or in local JSON files beside the server (`data/`, gitignored) when run locally, because they are the desk's own working state; the dashboard metrics are computed from that log by [server/lib/metrics.js](server/lib/metrics.js). The Meko adapter ([server/lib/meko.js](server/lib/meko.js)) speaks MCP directly over HTTPS with `fetch`, no SDK. Seeded demo data lives in [server/lib/seed-data.js](server/lib/seed-data.js).

### API

18 paths, 19 method-plus-path routes, all in [server/index.js](server/index.js):

| Method | Endpoint | What it does |
|---|---|---|
| GET | `/api/health` | Server plus Meko connection status and datapack |
| GET | `/api/agents` | The desk agents (Raka, Maya) with their roles |
| GET | `/api/tickets` | List tickets, newest first (`?agent=raka` or `?agent=maya` filters to one agent's queue) |
| POST | `/api/tickets` | Open a ticket (creates a Meko conversation); body may set `agentId` (`raka` or `maya`, defaults to `raka`) |
| GET | `/api/tickets/:id` | One ticket with its trace |
| POST | `/api/tickets/:id/search` | `memory_search` for past fixes, with relevance scores |
| POST | `/api/tickets/:id/apply` | `memory_get_by_id` plus draft the reply from the stored fix |
| POST | `/api/tickets/:id/resolve-conflict` | Record which disagreeing fix stands and draft from that fix |
| POST | `/api/tickets/:id/dismiss-conflict` | Record that a flagged group is not a conflict for this ticket |
| POST | `/api/tickets/:id/draft` | Save an edited draft reply |
| POST | `/api/tickets/:id/send-reply` | `conversation_add_message`, logs the turn plus reasoning |
| POST | `/api/tickets/:id/resolve` | `memory_add` with the full trace; updates the session log |
| POST | `/api/tickets/:id/promote` | `memory_promote` to shared knowledge (operator-only: send the operator token as the `x-operator-token` header; without it the endpoint answers 403) |
| GET | `/api/tickets/:id/conversation` | `conversation_get` with messages |
| GET | `/api/conversations` | `conversation_list` (operator-only) |
| GET | `/api/memories` | `memory_get_all`, regular plus promoted, resolutions only (`?refresh=1` bypasses the 10-minute cache) |
| PATCH | `/api/memories/:id` | `memory_update` (operator-only correction, recorded on the trace) |
| GET | `/api/metrics` | Reuse rate plus minutes saved, computed from the session log |
| POST | `/api/seed-demo` | Idempotent seed of the 12 demo resolutions |

Promote, memory correction, and the conversation list are operator-only. The public demo has no Promote or correction button, and those endpoints stay closed unless the server has an operator token configured (`OPERATOR_TOKEN` or `MEKO_OPERATOR_TOKEN` in the environment; never commit a real value). An operator promotes a resolved ticket with:

```
curl -X POST https://already-solved.netlify.app/api/tickets/<ticket-id>/promote -H "x-operator-token: $OPERATOR_TOKEN" -d '{}'
```

Requests are also rate limited per IP on a best-effort per-instance basis in the hosted serverless runtime (30 POSTs/min overall; 10/min for `GET /api/memories?refresh=1`, `POST /api/seed-demo`, and `PATCH /api/memories/:id`; plain GETs are unthrottled). Over the limit the API answers 429 with a `Retry-After` header. Input fields are capped server-side (title and customer 200, channel 50, description 5,000, fix, diagnosis, and verification 5,000, outcome 500, draft 10,000, corrected memory text 20,000 characters); oversized fields are rejected with a 400. The 12 seed memories stay read-only even for an operator: PATCH on one answers 403.

## Demo data

The 12 seeded demo resolutions, from [server/lib/seed-data.js](server/lib/seed-data.js). They were written for this demo (invented cases, not real customer history), each with a full trace (symptoms, diagnosis, fix, verification, outcome). Each is stored in Meko with metadata `kind: 'resolution'`, `demo: true`, and its `seedTicket` id, and labelled "Demo data" in the UI. `POST /api/seed-demo` is idempotent: it checks regular and promoted memories for each `seedTicket` and skips the ones already stored (clean-run check: 0 created, 12 skipped).

| seedTicket | Title | Customer |
|---|---|---|
| seed-01 | Checkout button does nothing on Safari | Northwind Retail |
| seed-02 | Invoice PDF shows the wrong tax rate | Brightline Studio |
| seed-03 | Password reset email never arrives | Harbor Logistics |
| seed-04 | Dashboard charts show yesterday's data | Copperfield Analytics |
| seed-05 | CSV export stops after 1,000 rows | Meridian Health |
| seed-06 | Two-factor code rejected on first try | Beacon & Co |
| seed-07 | Slack notifications arrive twice | Fieldstone Legal |
| seed-08 | Mobile app crashes when opening attachments | Aldergrove Dental |
| seed-09 | New user invites land in spam | Juniper Schools |
| seed-10 | Search misses tickets by customer name | Solace Travel |
| seed-11 | Webhook deliveries fail with 401 | Pinnacle Fitness |
| seed-12 | Report totals differ from the dashboard | Lakeside Manufacturing |

## Verified numbers

Current proof, checked against the code and live desk:

- `npm test`: **107 pass, 0 fail, 1 skipped** of 108 tests. The skipped test is the live happy path, which runs only when a Meko key is provided.
- Playwright mock end-to-end (`npm run qa`): **90/90 checks pass** at desktop 1280px and mobile 390px. It uses the real server with a local mock Meko, writes nothing to the live datapack, and covers sandbox isolation, hosted read-only proof, decision packet storage and read-back, search past auto-notes, apply restrictions, form reset, send and conversation log, resolve locking, dashboard counts, proven-reuse learning, promoted knowledge read-back, memories, operator-only seed, evidence promotion, correction and memory promote, mobile layout, touch targets, and app console errors outside injected error-state responses.
- Playwright live read-only: the hosted queue, resolved tester ticket, dashboard, memories, and mobile views rendered from the live desk with GET requests only. The Netlify HUD script injected by the host is blocked by the app CSP and appears in the browser console; that host console noise is disclosed rather than hidden by weakening CSP.
- Live relevance in recorded runs: seed-01 matched a Safari checkout ticket at about **0.73 to 0.75**, with the next best match around **0.32 to 0.35**. Scores are read from the screen during a live demo because Meko search can vary by run.
- Tester evidence: one genuine tester, Maskur Ramadhan, three sessions. First session, 10 Dec 2026: Safari checkout ticket resolved from memory in under one minute, best match **0.66**. Second session, 21 to 22 Dec 2026: sync ticket, best match **0.35**, solved fresh. Third session, 22 Dec 2026: free workspace entering a paid trial, best match **0.34** marked weak, notice immediately clear, solved fresh. Hosted dashboard now **3 resolved**, **1 from memory**, **2 fresh**, **33% reuse**, **6.8 minutes saved**, **1.2 minutes** average handle time. One tester, not a pilot; one more unique tester is still needed. Matches below **0.50** relevance are marked weak, and applying one requires an explicit two-step override recorded on the trace.
- Hosted state: **15 visible stored resolutions** (12 labelled demo seeds plus three tester resolutions), **18 raw Meko records** (15 stored resolutions plus 2 conversation auto-notes plus 1 hidden promoted record), and **0 stored resolutions promoted to shared knowledge**. A promoted record is a hidden Meko record, not automatically a stored resolution, which is why the promoted stored-resolution count can read 0 while the raw total includes 1 promoted record.
- Minutes saved: `max(0, 7 - handle minutes)` per memory-resolved ticket only. Fresh solves save 0. Handle time runs from ticket intake to resolve and is rounded to one decimal ([server/lib/metrics.js](server/lib/metrics.js)).
- Memories list cache: stale-while-revalidate with a 10-minute TTL and an 8.5-second fetch timeout. A cold fetch that times out returns a fast 503 with Try again instead of a 502. The list loads the first 100 regular and first 100 promoted records and reports `truncated: true` if Meko holds more than that page.
- Conversation turns can arrive late. Recorded runs observed the turn after 7.9 seconds and in other runs after roughly 25 to 35 seconds. The desk polls every 5 seconds for up to 45 seconds and keeps a manual Refresh button.

## Decision packet artifacts and sandbox sessions

Every resolution stores a whole decision packet as a Meko artifact with `artifact_put`: the ticket, matches considered, applied memory, draft reply, decision trace, diagnosis, fix, and verification in one JSON file. The packet can be opened from the ticket, a match card, or a memory card, and the dialog reads the file back with `artifact_get`. It is not a summary typed into the page.

Visitors work in My sandbox. A sandbox resolution stays in that browser session, is searchable by the same visitor on a later sandbox ticket, and does not write shared memory or move hosted metrics. Hosted evidence is read-only in the public demo. A verified sandbox resolution can be promoted to hosted evidence only by the operator, which creates the hosted memory, a hosted decision packet linked to the sandbox packet, and the hosted session entry. Existing hosted tester resolutions predate decision packets, so the hosted packet count starts at 0. On the Meko Free plan, artifacts soft-expire 30 days after last access; reading a packet resets that clock and re-uploading the same bytes recovers it.

## Honest limits

- **Hosted demo, no auth.** The desk runs live at https://already-solved.netlify.app (Netlify Free: static frontend + one serverless function, see `netlify.toml`; deploy with `./scripts/deploy-netlify.sh`, which deploys then warms the cache). The demo is public with no login, and one install still serves one team - no multi-team support. Running it locally is still one command (`npm start`). The ticket queue and session log live in a shared Netlify Blobs store (`already-solved-desk`, strong consistency, one key per ticket and per session entry), so every function instance sees the same queue; locally and in tests they live in `DATA_DIR` JSON files instead (see [docs/deploy-demo.md](docs/deploy-demo.md)). `/api/health` reports the live backend as `ticketStore`. The Blobs store persists across deploys. The hosted queue and session log hold genuine tester evidence, so they must not be cleared to recreate an empty dashboard. Any Demo Day state change needs an explicit preflight decision that preserves that evidence.
- **Meko free tier.** Demo and judging traffic fit the free tier (10 datapacks, 1,000 conversation turns; [source](https://docs.mekodata.ai/use-meko/datapacks/)). Very heavy use would need a paid tier; nothing in the product buys one.
- **Search quality is Meko's.** Relevance scores come from Meko's hybrid search. A low score (under about 0.20) means "read the fix before trusting it"; the UI says so on the match card.
- **Conflict detection is a text fingerprint, not understanding.** Two stored fixes count as a conflict when their issue token sets score Dice >= 0.5 and their fix token sets score Jaccard < 0.5 (see [docs/conflicts.md](docs/conflicts.md)). The same issue described in very different words can score below 0.5 and be missed; two different issues sharing vocabulary can be flagged and must be dismissed. Detection considers the five stored resolutions shown after filtering Meko auto-notes from a wider candidate set, and memories stored before 6 Dec 2026 (including all seeds) carry no fingerprint and never conflict. A conflict group only surfaces when it is relevant to the current ticket: its best member must score >= 0.5 and >= 0.6x the search's top score, so an unrelated ticket never shows the panel even when both disagreeing memories are among the five shown resolutions. The gate can hide a real conflict when the ticket matches it only weakly; the group is hidden, not dismissed, and can surface on a later ticket.
- **Promote is one-way and permanent.** `memory_promote` moves a memory out of the agent store into the knowledge base and evicts it from regular memory. Promoted memories stay listed (marked "Promoted") but no longer appear in `memory_search` results - and they cannot be deleted afterwards: `memory_delete_by_id` returns `memory_is_promoted`, and `knowledgebase_delete_document` does not find them. Only promote a memory you are sure about.
- **PROBE4 promoted memory is undeletable but hidden.** During adapter probing, one memory (`e3297df2-313f-46fd-a9f0-ce22661d1707`, "PROBE4 CORRECTED TEXT") was promoted and cannot be deleted by any Meko API. It is hidden from the Memories list (the list drops rows whose trace has no fix) and never returned by search. It still counts in the raw "Memories in Meko (including Meko's auto notes)" total, which is Meko's own count.
- **Conversation turns arrive late.** Meko writes conversation messages asynchronously. Right after a reply is sent, the conversation log can be empty; the turn shows up after roughly 25 to 35 seconds (7.9s in the QA run). The desk polls the log every 5 seconds for up to 45 seconds, with a visible waiting state and a Refresh button, rather than pretending the turn was lost. If a write takes longer than 45s, one manual Refresh is needed.
- **Deleting a conversation is unreliable.** `conversation_delete` returns `{"status":"deleted"}` but Meko keeps listing the conversation afterwards - observed 10+ minutes after successful deletes, in repeated cleanup checks (the ticket conversation persisted each time). This is Meko-side behavior, not a bug in this desk. Test and QA cleanup therefore verifies only that test *memories* are gone (by re-listing) and reports leftover conversations instead of claiming they were deleted. Leftover test conversations are empty trace records; they do not affect the product.
- **Memories-list cache is stale-while-revalidate, 10 min at most.** A resolve, promote, correction, or seed invalidates the cache at once, so a list the desk itself changed is never stale. A change made outside this desk (another desk, direct Meko use) can take up to 10 min to appear unless Refresh is pressed (`GET /api/memories?refresh=1`, which forces a live read). A stale-but-present list is served instantly while a background refresh runs, and a cold fetch that exceeds 8.5s returns a fast 503 (`MEMORIES_LOADING`, Try again) instead of a 502 - the 10s Netlify function cap can never be hit by this endpoint (see `server/index.js`, cache block F5; tests in `tests/memories-cache.test.js`).
- **Handle time starts at intake.** Minutes saved is measured from the moment the ticket is opened to the moment it is resolved, against a 7-minute baseline. A ticket left open for hours shows zero minutes saved, not a negative number. Only tickets solved from memory count toward minutes saved; fresh solves count toward the total resolved, not toward saved minutes.
- **Meko writes its own notes too.** Every `conversation_add_message` turn makes Meko auto-extract a short summary memory from the conversation. Those notes carry no fix, so the desk keeps them out of the past-fix list and the memory list (only stored resolutions, `kind: 'resolution'`, are shown there). They still count in the dashboard total, labelled "Memories in Meko (including Meko's auto notes)", because that number is Meko's own raw count.
- **Out of scope by design.** No email ingestion, no live chat widget, no voice, no multi-channel (WhatsApp, social, SMS), no SSO or roles beyond Meko datapack roles, no billing or subscriptions, no multiple workspaces in one install, no model choice.
- **Seed data is invented; tester evidence is separate.** The 12 seeded resolutions are invented demo cases, labelled as such. The hosted queue also holds one genuine tester ticket and its stored resolution. That tester result is evidence from one person, not a customer pilot.

## Not measured yet

- Reuse rate and minutes saved from a real support team using the desk for a week. One tester has completed the loop; no pilot team has used it yet, so no real-team numbers exist.
- First-contact resolution and repeat-contact benchmarks for SaaS support teams specifically, not all industries.
- Eight presentation numbers remain unmeasured: measured handle-time fall on a real team, first-contact resolution change on a real team, teams who try the Free tier after Demo Day, HackerEarth challenge page visitor count, sourced share of help desk spend held by teams under 50 agents, sourced count of small SaaS companies with a 3 to 10 agent team by region, sourced tickets per agent per month, and sourced free-to-paid conversion rate at the $19 price point.

## Meko plan limits

Meko plan limits were read from the official Meko pricing page and usage quotas. Free is a one-time allowance for the life of the account: 10 datapacks, 100 MB knowledge storage, 1,000 conversation turns, 10,000 memory adds, 1,000 memory searches, 1,000 knowledge base searches, and 10M Workbench tokens. Standard is $25/month: 50 datapacks, 5 GB, 10,000 turns, 30,000 adds, 5,000 memory searches, 5,000 KB searches, and 50M tokens, with limits resetting each calendar month.
