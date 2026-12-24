# Demo video script, already-solved

Status: final rerender script. The public video at
https://www.youtube.com/watch?v=tVs17H6ZWKA runs 2 minutes 59 seconds
and shows approval, product knowledge, and comparison metrics. It
predates the agent resolver and benchmark, so this script replaces it
before publish.

Runtime target: under 4 minutes. English narration only. Read all
scores and dashboard numbers from the recording screen.

## Narration

1. This ticket was already solved.
2. The fix existed, but the next agent could not see it.
3. Support teams solve the same issue again and again.
4. Already Solved gives the desk one shared memory, powered by Meko.
5. Raka handles billing, checkout, and accounts.
6. Maya handles technical, sync, and integration tickets.
7. Both agents read and write the same Meko datapack.
8. Before solving, Raka searches shared memory for past fixes.
9. Five stored resolutions come back with relevance scores.
10. Every match carries its full decision trace.
11. Symptoms, diagnosis, the fix that worked, and verification together.
12. One click applies the proven fix and drafts the reply.
13. Raka edits one line for this customer, then sends.
14. In the sandbox, the agent resolver searches first and applies only a verified fix.
15. Weak or injection tickets escalate to a person, with no weak fix applied.
16. Every agent resolution waits in the human approval queue before it becomes shared learning.
15. When Maya meets a similar ticket, she finds Raka's stored fix.
16. The desk marks cross-agent reuse, with the storing agent named.
17. When two stored fixes disagree, the desk shows the conflict.
18. The chosen fix stands, and the decision enters the trace.
19. Outcomes teach the ranking, but only within strict limits.
20. Proven reuse adds a small bonus, capped so popularity cannot bury relevance.
21. Promoted knowledge reads back into search, labelled shared knowledge.
22. One real tester resolved a genuine Safari checkout ticket from memory.
23. Best match scored zero point six six, closed in under one minute.
24. Matches below zero point five zero are marked weak, and applying one takes a two step override.
25. Second session best match scored zero point three five and was not applied.
26. Third session best match scored zero point three four, the weak notice was clear, and that ticket solved fresh.
27. The hosted dashboard records three resolved, one from memory, two fresh, thirty-three percent reuse, six point eight minutes saved.
28. Visitors try the full desk in a per session sandbox, without changing hosted evidence.
29. Every resolution stores a decision packet artifact in Meko, read back as one file.
30. On twenty-four labelled benchmark cases, memory-first is correct on twenty-three.
31. The no-memory baseline is correct on twelve and resolves none.
32. One wrong fix is held by approval, where a human can reject it.
33. The suite passes one hundred seven tests, and browser quality checks pass ninety of ninety.
34. One unique tester is still needed, because all three sessions came from the same tester.
35. Hosted packets start at zero, artifacts can expire, and direct Postgres stays unused.
36. The desk is live, and the memory loop runs against real Meko.
37. Solve it once, and never solve it twice.

## On-screen proof card

Use exact output from recording day. Current recorded proof:

- npm test: 107 pass, 0 fail, 1 skip.
- Playwright mock QA: 90/90 pass, desktop and mobile.
- Live desk: real Meko search, apply, send, resolve, cross-agent reuse,
  conflict choice, sandbox isolation, and decision packet read-back
  shown in the capture.
- Tester evidence: one genuine tester, Maskur Ramadhan, across three
  sessions, best match 0.66 and under one minute in the first, best
  match 0.35 and solved fresh in the second, best match 0.34 marked
  weak and solved fresh in the third, 6.8 minutes saved in total.
  Hosted dashboard: 3 resolved, 1 from memory, 2 fresh, 33% reuse.
  Matches below 0.50 relevance are marked weak, and applying one takes
  an explicit two-step override. Label one tester, not a pilot. One
  more unique tester is still needed.
- Benchmark: 24 labelled local cases, memory-first correct 23 of 24,
  resolves 13 to approval, 1 wrong fix held by approval; baseline
  correct 12 of 24, resolves 0. Separate from hosted tester metrics.
- Agent mode: name the mode on screen. Deterministic fallback is not
  an LLM. Model usage appears only when a configured model runs.
- Honest limits: hosted decision packets start at 0, artifacts can
  expire, direct Postgres is not claimed, and one unique tester is
  still needed.

If any number changes before recording, the proof card and narration
must change with it. Do not carry a number from this file into the
export without checking the recording-day source.

## Shot list

See docs/storyboard.md for timing, capture setup, subtitle band,
assets, and QA. The short shot order is queue, two-agent switcher,
search, trace, agent resolve to approval, agent escalation on a weak or injection ticket, Maya cross-agent reuse, conflict choice, benchmark panel,
learning and knowledge read-back, tester evidence, hosted dashboard,
sandbox and decision packet, proof card with honest limits, live
queue close.

## Subtitle rule

Subtitles equal narration word for word, maximum two lines, dedicated
bottom band, no lower-third inside the subtitle band, readable at phone
size.

Published state: the public video shows the final recorded state,
3 resolved tickets, 1 from memory and 2 fresh, 33% reuse, and 6.8
minutes saved, with per-session sandbox and decision packet artifacts.
Current proof is npm test 107 pass with 1 skip and Playwright mock QA
90/90.

Current package note: the sandbox agent resolver searches memory, product knowledge, and past conversations first, applies only a verified fix at relevance 0.50 or higher with a safe margin, drafts the reply, and sends the resolution to human approval. Weak or ambiguous context escalates to a person. A configured OpenAI-compatible model can draft from cited context; without one, the deterministic fallback runs and is labelled as not an LLM. Instruction-like text in tickets or retrieved context is treated as data and stripped from drafting. Only approved fixes become searchable shared learning or move metrics. Four product runbooks ingest idempotently into Meko knowledge; passages are reading context and cannot be applied as verified fixes. The reproducible local benchmark compares memory-first with a no-memory baseline on 24 labelled cases: memory-first is correct on 23 of 24, resolves 13 to approval, and holds 1 wrong fix in approval; the baseline resolves 0 and is correct on 12 of 24 by escalating. Benchmark rows stay separate from hosted tester metrics. Current proof is npm test 107 pass, 1 skip, and Playwright mock QA 90/90. The public video at https://www.youtube.com/watch?v=tVs17H6ZWKA shows approval, product knowledge, and comparison metrics, but predates the agent resolver and benchmark, so a final rerender is required before publish. Direct Postgres is not claimed: Meko documents AMP Postgres databases in a datapack, memory and conversations are not exposed as user-facing tables, and no AMP database has been created for this desk.
