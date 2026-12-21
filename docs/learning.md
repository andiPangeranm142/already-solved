# Measured learning and knowledge read-back

Already Solved ranks a past fix by relevance first, then by outcomes the desk can prove.

## Signals

- Proven reuse: a stored fix was applied to a ticket and that ticket was resolved. The count comes from resolved tickets, with the session log as a fallback for older records. One ticket counts once.
- Conflict kept: a person chose this fix when two stored fixes disagreed.
- Conflict set aside: a person chose another fix in that disagreement.
- Conflict dismissed: a person said the group was not a real disagreement. Dismissal is recorded, but it does not change rank.
- Correction: an operator corrected the stored memory. The count is shown in the learning record, but it does not change rank by itself.

## Rank rule

Evidence rank equals relevance plus a bounded adjustment:

- Proven reuse adds 0.03 each time, capped at 0.09.
- A conflict set-aside subtracts 0.04 each time, capped at 0.08.
- Keeping a fix in a conflict is recorded as evidence, but it does not add a second bonus. If that fix then resolves the ticket, proven reuse is the bonus.

The match card shows relevance, evidence rank, proven reuse, conflict outcomes, and the adjustment. A weak match cannot bury a strong one through popularity alone.

## Shared knowledge

Promoted resolutions no longer appear in Meko `memory_search`. Search reads promoted resolutions back from the knowledge list, scores the ticket issue against the stored title and symptoms with the same token method used for conflict fingerprints, and merges clear matches into the result list. Those cards are labelled Shared knowledge, and their score source is recorded as local knowledge text scoring rather than Meko relevance.

Promote stays operator-only. It is permanent, so the public demo has no Promote button.

## Proof

- Unit tests: `tests/learning.test.js`.
- Mock end-to-end: `npm run qa` proves the dashboard proven-reuse count, promotes a mock resolution through the operator endpoint, then finds that promoted resolution again through search and checks the proven seed rank adjustment.
- Hosted evidence already in the desk gives the Safari seed one proven reuse from the genuine tester ticket. No new tester result is claimed by this feature.

## Limits

- The loop learns from recorded desk outcomes only. It does not know whether the customer stayed satisfied after the reply.
- Knowledge read-back uses text overlap, not Meko hybrid relevance, because promoted memories are absent from `memory_search`.

Decision packet artifacts store the whole resolution evidence file in Meko and can be read back from the ticket, match, or memory card. Sandbox resolutions keep their packet and session-local reuse signals inside the visitor session. Only an operator-promoted hosted resolution enters shared memory, hosted learning, and hosted metrics. Direct Postgres remains unused.
