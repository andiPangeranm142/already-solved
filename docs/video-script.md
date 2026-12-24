# Demo video script, already-solved

Status: published script. The public video at
https://www.youtube.com/watch?v=WW9zRxW4NEU runs 2 minutes 40 seconds
with the recall board desk, weak-match gate, tester evidence across
three sessions from one tester, per-session sandbox, and decision
packet artifacts. The proof card states 98 tests passing with
1 skip and Playwright mock QA 85/85.

Runtime: 2 minutes 40 seconds. English narration only. Read all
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
14. Memory assists the agent, and it never replaces the agent.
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
30. The suite passes ninety-three tests, and browser quality checks pass eighty of eighty.
31. One unique tester is still needed, because all three sessions came from the same tester.
32. Hosted packets start at zero, artifacts can expire, and direct Postgres stays unused.
33. The desk is live, and the memory loop runs against real Meko.
34. Solve it once, and never solve it twice.

## On-screen proof card

Use exact output from recording day. Current recorded proof:

- npm test: 98 pass, 0 fail, 1 skip.
- Playwright mock QA: 85/85 pass, desktop and mobile.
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
- Honest limits: hosted decision packets start at 0, artifacts can
  expire, and direct Postgres stays unused.

If any number changes before recording, the proof card and narration
must change with it. Do not carry a number from this file into the
export without checking the recording-day source.

## Shot list

See docs/storyboard.md for timing, capture setup, subtitle band,
assets, and QA. The short shot order is queue, two-agent switcher,
search, trace, apply and send, Maya cross-agent reuse, conflict choice,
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
Current proof is npm test 98 pass with 1 skip and Playwright mock QA
85/85.

Current package note: resolve now enters a human approval queue. Only approved fixes become searchable shared learning or move metrics; edit and approve and reject are recorded on the trace. Search runs one labelled context search across memory, product knowledge, and past conversations. Four product runbooks ingest idempotently into Meko knowledge; passages are reading context and cannot be applied as verified fixes. The dashboard compares first-time and repeat resolutions by handle time, recorded steps, estimated retrieved context tokens, and answer consistency, with legacy hosted rows showing n/a where fields were never recorded. Current proof is npm test 98 pass, 1 skip, and Playwright mock QA 85/85. The published video predates this package and must be rerendered before publish.
