# already-solved

**Solve it once. Never solve it twice.**

A memory-first agentic support desk, built for [ContextCon 2027](https://www.hackerearth.com/lp/challenges/contextcon) (deadline 18 Jan 2027, 14:59 WIB). Support teams solve the same issue over and over because the fix that worked last month lives in one agent's head, in a closed ticket, or nowhere. already-solved turns every resolved ticket into shared team memory — with its full decision trace — in [Meko](https://mekodata.ai). When a matching ticket arrives, the agent starts from the fix that worked, adapts it, and stores the new resolution back. A repeated issue is solved from memory, not from scratch.

## How it works

1. **Open a ticket** — title, customer, channel, description. The desk opens a Meko conversation for the trace and searches shared memory for past fixes, showing each match with its relevance score.
2. **Apply the fix** — one click copies the stored fix into a draft reply. The agent edits the draft to fit the new ticket, then sends it. The turn is logged to the Meko conversation with the reasoning behind it.
3. **Resolve and store** — resolving stores the full trace (symptoms, diagnosis, fix, verification, outcome) back into Meko as a new memory, so the next matching ticket finds it.
4. **Watch the numbers move** — reuse rate and minutes saved are computed from the desk's own session log, never typed in. Baseline handle time is 7 minutes per ticket; minutes saved per ticket is clamped at zero.

Should features, all working: **promote** a proven memory to the datapack knowledge base (`memory_promote`), **conversation log** per ticket (`conversation_get`, `conversation_list`), and **correct a stored memory** (`memory_update`, with the correction recorded on the ticket's trace).

## Run it

One command, one environment variable:

```bash
cp .env.example .env   # then put your Meko key in .env
npm start              # serves http://localhost:3000
```

Or without the file:

```bash
MEKO_API_KEY=<your-meko-key> npm start
```

Get a free Meko key at <https://docs.mekodata.ai> (free tier: 10 datapacks, 1,000 conversation turns). The key is read from the environment or `.env`, held server-side only, and never committed. The frontend never sees it.

First run: press **Load demo data** in the queue (or `MEKO_API_KEY=<key> npm run seed`) to store 12 labelled demo resolutions in Meko. Then open a ticket about a Safari checkout button, a missing password-reset email, or any of the other demo issues, and watch it solve from memory. Demo entries are labelled "Demo data" in the UI and in the Meko metadata.

## Tests

```bash
npm test        # unit + adapter (mock Meko) + happy path (mock Meko)
npm run qa      # Playwright end-to-end against live Meko, desktop + 390px
```

`npm test` includes a live happy-path test that runs only when `MEKO_API_KEY` is set; it uses a unique marker per run and deletes the test-only memory it creates (verified gone by a re-list). The QA script and the live-E2E script do the same cleanup. After either run, the datapack holds only the 12 demo memories plus resolutions you stored yourself. Conversation cleanup is best-effort only: `conversation_delete` reports success but Meko keeps listing deleted conversations (see Honest limits).

If your Meko key lives in a multi-line note rather than as a bare token, extract the token first — exporting the whole note breaks the `Authorization` header:

```bash
MEKO_API_KEY=$(grep -o 'mko_tkn_[A-Za-z0-9]*' "$KEY_FILE")
MEKO_API_KEY=$MEKO_API_KEY npm test
```

## API

| Method | Endpoint | What it does |
| --- | --- | --- |
| GET | `/api/health` | Server + Meko connection status |
| GET / POST | `/api/tickets` | List tickets / open a ticket (creates a Meko conversation) |
| GET | `/api/tickets/:id` | One ticket with its trace |
| POST | `/api/tickets/:id/search` | `memory_search` for past fixes, with relevance scores |
| POST | `/api/tickets/:id/apply` | `memory_get_by_id` + draft the reply from the stored fix |
| POST | `/api/tickets/:id/draft` | Save an edited draft reply |
| POST | `/api/tickets/:id/send-reply` | `conversation_add_message`, logs the turn + reasoning |
| POST | `/api/tickets/:id/resolve` | `memory_add` with the full trace; updates the session log |
| POST | `/api/tickets/:id/promote` | `memory_promote` to shared knowledge |
| GET | `/api/tickets/:id/conversation` | `conversation_get` with messages |
| GET | `/api/conversations` | `conversation_list` |
| GET | `/api/memories` | `memory_get_all`, regular + promoted |
| PATCH | `/api/memories/:id` | `memory_update` (correction, recorded on the trace) |
| GET | `/api/metrics` | Reuse rate + minutes saved, computed from the session log |
| POST | `/api/seed-demo` | Idempotent seed of the 12 demo resolutions |

## Architecture

```
public/            static frontend (HTML, CSS, vanilla JS) — paper ledger UI
server/index.js    thin Node server, no framework; REST endpoints above
server/lib/meko.js Meko MCP adapter: direct HTTPS JSON-RPC, SSE parsing,
                   validation-error detection on HTTP-200 text responses
server/lib/metrics.js  pure reuse-rate / minutes-saved math (baseline 7 min)
server/lib/store.js    local JSON store: tickets + session log (gitignored data/)
server/lib/seed-data.js  12 demo resolutions, labelled demo
scripts/seed-meko.js   idempotent seed via memory_get_all + metadata match
tests/               metrics, adapter contract (mock MCP), happy path
qa/playwright-e2e.js desktop + 390px checks, zero console errors
```

Meko is the memory layer: every memory, conversation, and trace lives in the `meko_default_datapack` datapack. Tickets and the session log live in local JSON files beside the server (`data/`, gitignored) because they are the desk's own working state; the dashboard metrics are computed from that log.

## Honest limits

- **Local only.** The desk runs on one machine with one command. There is no hosted backend, no auth, and no multi-team support — one install serves one team.
- **Meko free tier.** Demo and judging traffic fit the free tier (1,000 conversation turns). Very heavy use would need a paid tier; nothing in the product buys one.
- **Search quality is Meko's.** Relevance scores come from Meko's hybrid search. A low score (under ~0.20) means "read the fix before trusting it"; the UI says so on the match card.
- **Promote is one-way and permanent.** `memory_promote` moves a memory out of the agent store into the knowledge base and evicts it from regular memory. Promoted memories stay listed (marked "Promoted") but no longer appear in `memory_search` results — and they cannot be deleted afterwards: `memory_delete_by_id` returns `memory_is_promoted`, and `knowledgebase_delete_document` does not find them. Only promote a memory you are sure about.
- **Conversation turns arrive late.** Meko writes conversation messages asynchronously. Right after a reply is sent, the conversation log can be empty; the turn shows up after roughly 30 seconds. The desk polls the log every 5 seconds for up to 45 seconds (with a visible waiting state and a Refresh button) rather than pretending the turn was lost.
- **Deleting a conversation is unreliable.** `conversation_delete` returns `{"status":"deleted"}` but Meko keeps listing the conversation afterwards — observed 10+ minutes after successful deletes. This is Meko-side behavior, not a bug in this desk. Test and QA cleanup therefore verifies only that test *memories* are gone (by re-listing) and reports leftover conversations instead of claiming they were deleted. Leftover test conversations are empty trace records; they do not affect the product.
- **Handle time starts at intake.** Minutes saved is measured from the moment the ticket is opened to the moment it is resolved, against a 7-minute baseline. A ticket left open for hours shows zero minutes saved, not a negative number.
- **Meko writes its own notes too.** Every `conversation_add_message` turn makes Meko auto-extract a short summary memory from the conversation. Those notes carry no fix, so the desk keeps them out of the past-fix list and the memory list (only stored resolutions, `kind: 'resolution'`, are shown there). They still count in the dashboard total, labelled "Memories in Meko (including Meko's auto notes)", because that number is Meko's own raw count.
- **No real customer data.** The 12 seeded resolutions are invented demo cases, labelled as such. They exist so the loop can be shown without a real support history.
