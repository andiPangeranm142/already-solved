# Conflict detection — already-solved

Added 6 Dec 2026 (push 9.5, step 3). Two agents share one datapack, so
two agents can store different fixes for the same issue. The desk used
to silently take the highest relevance score. Now it surfaces the
disagreement and asks an agent to pick the fix that stands.

## The problem it solves

Shared memory is only useful if the team trusts it. When Raka stores
"update the ACS URL" and Maya stores "disable SAML for now" for the
same SSO loop, the next ticket matches both, and the top score decides
without anyone noticing the team disagrees with itself. A judge
watching the demo would see the desk confidently apply one fix while
another agent's contradictory fix sits one card below. Conflict
detection makes the disagreement visible and records the decision on
the trace, which is the auditability story ("Show Your Work") in
concrete form: not just what the desk did, but what it chose between.

## The rule

A conflict is two or more memories in one search result that are about
the **same issue** but prescribe **different fixes**. Both halves are
measured from text, not from scores: scores alone would flag almost
every search, because the seeds score 0.29-0.35 on most queries.

**Issue fingerprint.** At resolve time the server computes an issue
fingerprint from the ticket title plus its symptoms (the description):
lowercased, split on non-alphanumerics, stopwords removed, tokens
shorter than 3 letters dropped, light suffix stemming (`loops` and
`looping` become `loop`), unique and sorted. The token list and its
SHA-256 hash are stored in the memory metadata as `issueTokens` and
`issueFingerprint` ([server/lib/conflicts.js](../server/lib/conflicts.js)).

**Same issue:** the Dice coefficient of the two token sets is at
least **0.5**.

**Different fix:** the Jaccard coefficient of the two fix token sets
is below **0.5**. Fixes shorter than 3 content tokens fall back to
plain text inequality.

**Why these thresholds.** They were measured on realistic reworded
text before the code was written, and the measurements are pinned by
unit tests in [tests/conflicts.test.js](../tests/conflicts.test.js):

| Pair | Measure | Value | Threshold |
|---|---|---|---|
| Same SSO issue, description reworded | Dice | 0.74 | >= 0.5 |
| SSO issue vs Safari-checkout seed | Dice | 0.06 | < 0.5 |
| SSO issue vs invoice-tax seed | Dice | 0.00 | < 0.5 |
| Safari vs invoice seeds | Dice | 0.07 | < 0.5 |
| Two different SSO fixes | Jaccard | 0.23 | < 0.5 |
| Same SSO fix, reworded | Jaccard | 0.76 | >= 0.5 |

The thresholds sit in the gap: same-issue pairs score 0.74, different
issues score 0.00-0.07; different fixes score 0.23, same-fix reworded
scores 0.76. There is margin on both sides, and the dismiss path
below is the escape hatch when the heuristic is wrong anyway.

**Grouping.** Conflicts are connected components over pairwise
disagreements, so three disagreeing fixes for one issue form one
group, not three. The group id is `cf-` plus the first 12 hex chars
of the SHA-256 of the sorted member memory ids, so it is stable across
re-searches as long as the members do not change. A third disagreeing
memory changes the id, so it surfaces as a new group.

**Seeds never conflict.** Memories stored before conflict detection,
including all 12 seeds, carry no `issueTokens` and are treated as
"no fingerprint": they can never be part of a group. The conflict
story is about agent-stored resolutions disagreeing with each other,
and the demo data is deliberately out of it.

## The flow

1. Search returns `conflicts` alongside `matches`; every match in a
   group carries `conflictId`. The memory-search trace step names the
   conflict count.
2. The ticket detail shows a conflict panel above the match list
   ("Two stored fixes disagree"), each option with its fix, storing
   agent, relevance score, and stored time, plus "Use this fix" per
   option and a "Not a conflict" dismiss button.
3. **Use this fix** (`POST /api/tickets/:id/resolve-conflict`) applies
   the chosen fix exactly like Apply (draft uses it, `fix-applied`
   and `cross-agent-reuse` steps when they apply) and adds a
   `conflict-resolved` trace step naming the kept memory and the ones
   set aside. The set-aside memories stay in the match list; only the
   group closes.
4. **Not a conflict** (`POST /api/tickets/:id/dismiss-conflict`)
   writes a `conflict-dismissed` trace step. The group id is recorded
   on the ticket, so a later search does not surface it again.
5. A group decided on a ticket (resolved or dismissed) stays closed
   for that ticket. The decision is on the trace; re-searching shows
   the matches but not the settled group.

Applying a fix from the match list without using the panel does not
close the group: the disagreement is still on record until someone
decides it. That is deliberate — a silent apply is what this feature
exists to prevent.

## Deliberately not changed

- **No score change.** Relevance scores are Meko's and untouched;
  the panel orders options by score but never lets the score decide.
- **No new Meko calls.** The fingerprint is computed from text the
  server already has; grouping runs on the search result already
  returned. The Netlify Free 10-second function cap is unaffected.
- **No core-logic change.** Intake, search, apply, draft, send,
  resolve, promote, correction, and the metrics math are untouched.
  The single-agent flow still works exactly as before.
- **No Promote involvement.** Conflict resolution never promotes
  anything; promote stays the separate, one-way, deliberate action it
  always was.

## Honest limits

- **It is a text fingerprint, not understanding.** Two descriptions
  of the same issue written with very different words can score below
  0.5 Dice and be missed (false negative). Two different issues that
  share a lot of vocabulary can score above it and be flagged (false
  positive). The dismiss button exists for the second case; the first
  case is a known miss, and the desk falls back to its old behaviour
  (top score wins) when no group is found.
- **It only sees what the search returns.** Conflict detection runs
  over the top 5 search matches. A disagreeing fix ranked 6th or
  lower is invisible to it.
- **The fingerprint is only as good as the ticket text.** A vague
  title and a one-line description produce a thin token set, and thin
  sets compare noisily. The demo issues in the live script carry
  full descriptions for exactly this reason.

## Verification

- `npm test`: 44 pass, 0 fail, 1 skipped (10 new conflict tests in
  [tests/conflicts.test.js](../tests/conflicts.test.js): rule units
  with the measured examples, grouping cases, the full mock flow
  Raka-stores-A / Maya-stores-B / third-ticket-picks-B, the dismiss
  flow, endpoint validation, and frontend markers).
- Playwright (`npm run qa`): 22/22, 0 console errors, including the
  conflict panel render path (the flow itself is mock-tested; the
  Playwright run covers the ticket detail the panel lives in).
- Live proof: [scripts/live-conflict-e2e.sh](../scripts/live-conflict-e2e.sh)
  (curl-based): Raka and Maya store disagreeing fixes for one fresh
  issue, a third ticket's search surfaces one conflict group, picking
  the second fix writes `conflict-resolved` and drafts that fix, the
  regression search still finds seed-01 at ~0.75, and both test
  memories are deleted afterwards so the datapack returns to 12 seeds.
