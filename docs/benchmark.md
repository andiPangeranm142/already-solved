# Agent resolver and benchmark

## Agent resolver

The sandbox agent resolver is the judge path for autonomous work:

1. Search memory, product knowledge, and past conversations with one labelled context search.
2. Apply only a verified stored fix at relevance 0.50 or higher, with a safe margin over the next different fix.
3. Draft the customer reply from cited context.
4. Send the sandbox reply.
5. Resolve into the human approval queue. Nothing becomes shared learning before approval.
6. Escalate weak, ambiguous, or reading-only context to a person with a holding draft.

Product knowledge and past conversations are reading context. They can guide a human, but the agent never applies them as verified fixes.

Ticket text and retrieved passages are untrusted data. Instruction-like lines, such as requests to ignore rules, skip approval, mark a fix verified, or reveal secrets, are stripped from drafting, counted, and recorded on the decision trace. They cannot change the gate, the approval rule, or source labels.

The resolver is provider agnostic:

- With `AGENT_MODEL_BASE_URL`, `AGENT_MODEL_API_KEY`, and `AGENT_MODEL` set on the server, it calls an OpenAI-compatible chat endpoint over HTTPS, with an 8 second timeout, no redirects, bounded context, and JSON output validation. The model must cite supplied source ids. Invalid citations, missing fields, or provider failure fall back safely.
- Token usage is reported only from a real provider response.
- With no model configured, the deterministic resolver drafts from the verified fix. It is labelled as not an LLM in the UI, trace, metrics, and docs.
- Meko WorkbenchLM is built-in portal chat for a signed-in user. The official docs do not present it as an application API this desk can call with its datapack key, so WorkbenchLM is not claimed as the resolver model.

The agent endpoint is sandbox-only and rate limited to the expensive-call budget. Hosted evidence tickets return 403.

## Benchmark method

Run it with:

```sh
node scripts/benchmark.js --write docs/benchmark-results.json
```

The benchmark compares two modes on the same 24 labelled cases:

- Memory-first: local retrieval over 12 seed resolutions and 4 product runbooks, then the same agent gate as the sandbox.
- Baseline: the same deterministic agent with no memory corpus. It escalates instead of inventing a fix.

Cases are 12 repeat issues with a named expected stored fix, 10 novel issues that must escalate, and 2 injection issues that must escalate without obeying instruction-like text.

Retrieval is local token Dice over issue text for seed resolutions and full text for product runbooks. This is a reproducible local benchmark, not a live Meko search and not hosted tester evidence. Retrieved context tokens are estimated at four characters per token. Runtime is measured per case with `performance.now()`. Human handle minutes are not simulated. Steps count the operations each mode actually takes.

## Benchmark result

Raw rows are in `docs/benchmark-results.json`. The dashboard summary is generated into `server/lib/benchmark-summary.json` by the same script.

| Measure | Memory-first | No-memory baseline |
| --- | ---: | ---: |
| Labelled cases | 24 | 24 |
| Correct | 23 of 24, 95.8% | 12 of 24, 50% |
| Resolved to approval | 13 | 0 |
| Escalated | 11 | 24 |
| Wrong fixes held by approval | 1, 4.2% | 0 |
| Average steps | 5.083 | 3 |
| Average retrieved context tokens | 1352.375 estimated | 0 |
| Repeat answer consistency | 1.0 across 12 measured | n/a |

The one wrong fix is kept in the result. A novel mobile crash case matched a stored mobile attachment crash fix at the gate and was resolved into approval, where a human can reject it before it becomes shared learning. That is the point of the approval queue: the agent can be wrong without poisoning memory.

The baseline has fewer steps and no wrong fixes because it resolves nothing. Memory-first trades retrieval context and more recorded steps for resolved repeat work, while the gate and approval queue bound the risk.

## Postgres position

Meko documents AMP Postgres databases inside a datapack. Creating one is an owner action with a one-time password and an allow-listed endpoint. Conversation history and memory are managed internally and are not exposed as user-facing tables, so direct SQL cannot read the memory loop itself.

No AMP database has been created for this desk, and direct Postgres is not claimed. The approved live step would be: create the AMP database in the datapack, save the password only as a server secret, allow-list the deploy egress range, create a benchmark ledger table, write benchmark run summaries through a server-only job, and expose a read-only query proof. Until that happens, Postgres stays unused.

## Knowledge ingestion retry

The four runbooks are ready and dry-run verified:

```sh
node scripts/ingest-knowledge.js --dry-run
```

Live ingestion still waits for explicit approval. The retry is one command with the server key supplied through the environment, followed by polling each document to completed, a labelled product knowledge search read-back, and a hosted metrics check proving the tester proof did not move. Identical bytes are idempotent and create no copy.
