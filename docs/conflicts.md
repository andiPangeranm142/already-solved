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

**Relevance gate.** A group only surfaces when it is about the
current ticket. Meko returns the top 5 matches for any query, and
unrelated memories routinely score 0.29-0.37 (the seed band), so
before this gate two disagreeing memories for one issue appeared as
a conflict panel on every ticket once they were in the top 5 —
including tickets about something else entirely. A group is shown
only when its best member score clears both bars:

- absolute: best member score >= **0.5** (`GROUP_MIN_BEST_SCORE`), and
- relative: best member score >= **0.6** of the search's top score
  (`GROUP_MIN_TOP_FRACTION`).

The top score is the best score of the whole search, including seeds
and other non-members. The gate uses the group's best member score,
not its worst: on their own issue the two SSO fixes score very
differently (0.84 vs 0.43), and the weaker member is relevant by
sharing the issue fingerprint, not by its own score. A group that
fails the gate is hidden, not dismissed: it is not recorded on the
ticket, so it can surface again on another ticket where it is
relevant. Null scores count as 0 (no signal, so the group hides).

Measured live 6 Dec 2026, two disagreeing SSO memories staged in the
datapack (the same texts as the threshold table above):

| Ticket searched | Top match (score) | SSO memory A | SSO memory B | Group best | Panel |
|---|---|---|---|---|---|
| SSO login loops (relevant) | SSO B (0.84) | 0.43 | 0.84 | 0.84 | Shown |
| Safari checkout (unrelated) | seed-01 (0.75) | 0.32 | 0.33 | 0.33 | Hidden |
| Invoice tax (unrelated) | Report totals (0.42) | not in top 5 | not in top 5 | — | None (no group) |
| Refund email (unrelated) | Report totals (0.53) | not in top 5 | not in top 5 | — | None (no group) |
| Password reset (unrelated) | Password reset (0.61) | not in top 5 | 0.37 | — | None (only one member) |

The two bars were chosen because each covers the other's blind spot:
the absolute bar blocks a group on a weak search where everything
scores low (a relative-only bar would pass a 0.25 group against a
0.30 top), and the relative bar blocks a mid-scoring group trailing
an unrelated strong top match (an absolute-only bar would pass a 0.55
group behind a 0.75 seed). On the measured cases the true positive
clears both bars with margin (0.84 vs 0.50 and vs 0.50) and the false
positive fails both (0.33 vs 0.50 and vs 0.45). The measured false
positive is pinned by unit tests in
[tests/conflicts.test.js](../tests/conflicts.test.js) (relevance gate:
true positive shows, false positive hides; boundaries of both bars;
null scores hide), and by the mock flow (unrelated ticket hides the
group while both SSO memories are in its top 5; the SSO ticket still
shows it).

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
- **The relevance gate can hide a real conflict.** When a ticket
  matches the disagreeing fixes only weakly (best member below 0.5,
  or below 0.6x an unrelated top match), the panel does not appear
  and the desk falls back to its old behaviour (top score wins).
  The group is not dismissed, so it can still surface on a later
  ticket that matches it better.
- **The fingerprint is only as good as the ticket text.** A vague
  title and a one-line description produce a thin token set, and thin
  sets compare noisily. The demo issues in the live script carry
  full descriptions for exactly this reason.

## Verification

- `npm test`: 48 pass, 0 fail, 1 skipped (14 conflict tests in
  [tests/conflicts.test.js](../tests/conflicts.test.js): rule units
  with the measured examples, grouping cases, the relevance gate
  (measured true positive shows, false positive hides, both bars'
  boundaries, null scores hide, and the mock flow where an unrelated
  ticket hides the group while the SSO ticket shows it), the full mock
  flow Raka-stores-A / Maya-stores-B / third-ticket-picks-B, the dismiss
  flow, endpoint validation, and frontend markers).
- Playwright (`npm run qa`): 22/22, 0 console errors, including the
  conflict panel render path (the flow itself is mock-tested; the
  Playwright run covers the ticket detail the panel lives in). The
  relevance gate touches no UI code, so no new Playwright case was
  needed: the panel renders whatever `conflicts` the API returns, and
  the gate only changes which groups the API returns.
- Live proof: [scripts/live-conflict-e2e.sh](../scripts/live-conflict-e2e.sh)
  (curl-based): Raka and Maya store disagreeing fixes for one fresh
  issue, a third ticket's search surfaces one conflict group, picking
  the second fix writes `conflict-resolved` and drafts that fix, an
  unrelated Safari-checkout ticket searched while both SSO memories
  are still in the datapack shows no conflict panel (the key
  false-positive assertion, with both SSO memories verified present
  in its matches), the regression search still finds seed-01 at ~0.75,
  and both test memories are deleted afterwards so the datapack returns
  to 12 seeds.
