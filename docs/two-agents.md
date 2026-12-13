# Two agents, one shared datapack - already-solved


> Current status note: live cross-agent proof has run against the deployed desk: Maya found the fix Raka stored and the trace recorded cross-agent reuse. Current proof is in README Verified numbers.
Added 5 Dec 2026 (recorded design note). The desk runs two agents who share
one Meko datapack. This note records the design, the demo flow, and the
things deliberately not changed.

## The agents

| Agent | Focus |
|---|---|
| Raka | Billing, checkout and account issues |
| Maya | Technical issues, sync and integrations |

Defined in [server/lib/agents.js](../server/lib/agents.js) (`AGENTS`).
Raka is the default agent: tickets created without an `agentId`, and
tickets stored before agents existed, belong to Raka. An unknown
`agentId` also falls back to Raka instead of failing intake.

## One datapack, two queues

- Both agents read from and write to the same datapack
  (`meko_default_datapack`, `c98ebdf5-cb4d-48e3-983f-1c247f223395`).
  There is no second datapack. Nothing in the Meko setup changed.
- Each agent has its own ticket queue: `GET /api/tickets?agent=raka`
  and `?agent=maya`. An unknown `?agent=` value returns the full queue
  rather than silently mapping to one agent.
- The dashboard metrics stay team-wide: reuse rate and minutes saved
  are computed from the whole session log, not per agent.

## Attribution: who stored it

Every resolution stored by either agent records the storing agent in
the Meko memory metadata:

- `agentId`: `raka` or `maya`
- `agentName`: `Raka` or `Maya`
- `appliedMemoryStoredBy`: the agent who stored the memory this
  resolution was solved from, when it was solved from memory

The same fields land on the ticket (`ticket.resolution.agentId`,
`ticket.resolution.agentName`) and on the session log entry, and the
resolve trace step names the agent ("Resolution stored in Meko as a
new memory by Maya...").

Seed memories and memories stored before agents existed carry no agent
fields. They read as unattributed, never misattributed: the UI shows no
"Stored by" line for them, and `storedByFromMetadata` returns null.

## Cross-agent reuse: what the judge sees

When Maya searches and the top match is a memory Raka stored:

1. The match card shows "Stored by Raka" plus a "Cross-agent reuse"
   badge, and a note that applying it reuses shared team memory.
2. The memory-search trace step says the best match was stored by
   Raka (reuse across agents).
3. Applying the fix writes a dedicated `cross-agent-reuse` trace step:
   "Cross-agent reuse: this fix was stored by Raka and is now solving
   Maya's ticket. One shared datapack, both agents."
4. The Memories list shows "Stored by Raka" on Raka's memories and
   "Stored by Maya" on Maya's.

The match payload carries `storedByAgent` (`{id, name}`) and
`crossAgent` (true when the storing agent differs from the ticket's
agent), computed server-side in `handleSearchTicket`. The frontend
renders what the server says; it never guesses attribution.

## Deliberately not changed

- **One Meko client identity.** Both desk agents call Meko through
  the same client agent id (`already-solved:web`). The desk agents are
  a product-level identity; the datapack is the shared store, and the
  desk agent is recorded in memory metadata and on the ticket trace.
  Splitting the Meko `agent_id` per desk agent was not done: Meko's
  agent scoping of `memory_search` is unverified, and a split risks
  hiding one agent's memories from the other, which would break the
  shared-memory proof this step exists to show.
- **No core-logic change.** Intake, search, apply, draft, send,
  resolve, promote, correction, and the metrics math are untouched.
  The single-agent flow still works exactly as before; a ticket with
  no agent behaves as a Raka ticket.
- **No new Meko calls.** Attribution rides on metadata the existing
  `memory_add`, `memory_search`, and `memory_get_by_id` calls already
  carry. No extra call was added to any request path, so the Netlify
  Free 10-second function cap is unaffected.
- **No second datapack, no pricing change.** The demo desk shows two
  agents to prove collective memory; the pricing tiers still start at
  1 agent on Free (see `docs/pitch.md`).

## Demo flow (Demo Day beat)

1. Switch to Raka. Open a ticket about a fresh issue (one with no
   matching seed), solve it fresh, resolve and store.
2. Switch to Maya. Open a ticket with the same symptoms.
3. Search memory: Raka's memory is the top match, labelled
   "Stored by Raka" with the "Cross-agent reuse" badge. Read the
   relevance score aloud from the screen.
4. Apply the fix, edit one visible line, send the reply.
5. Point at the trace: the `cross-agent-reuse` step names Raka and
   Maya. Say the line: one team, one memory, the fix outlives the
   agent who found it.
6. Do not resolve Maya's ticket on stage unless the demo needs the dashboard to move. If a staged test resolution is stored, delete only that marker memory afterwards and verify it is gone by re-listing. Seeds and the genuine tester resolution stay.

The scripted version of this flow is
[scripts/live-cross-agent-e2e.sh](../scripts/live-cross-agent-e2e.sh)
(curl-based: Node fetch from the dev VM cannot reach Netlify or Meko,
see README Honest limits). The mock version is
[tests/agents.test.js](../tests/agents.test.js).

## Verification record

- Historical agent run: the agent tests passed on the mock. Current suite proof is in README Verified numbers.
  The 4 new agent tests cover the agent list, the agentId default and
  fallback, the per-agent queue filter, the full cross-agent flow on
  the mock (Raka stores, Maya finds, applies, stores as Maya), and
  the switcher UI.
- Live cross-agent E2E against the Netlify deployment: passed in recorded live runs on 5 Dec and 8 Dec 2026. Maya found the fix Raka stored, the match showed cross-agent reuse, and the trace recorded the reuse. Test memories were cleaned by marker and verified gone. Seeds and later tester evidence were not cleanup targets.
