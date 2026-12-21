# Demo video script, already-solved

Status: published script. The public video at
https://www.youtube.com/watch?v=fqNibkeuGC4 runs 2 minutes 23 seconds
with the recall board desk, weak-match gate, and tester evidence
across two sessions. The proof card states 84 tests passing with
1 skip and Playwright mock QA 64/64.

Runtime: 2 minutes 23 seconds. English narration only. Read all
scores and dashboard numbers from the recording screen.

## Narration

1. This ticket was already solved. The fix exists. The agent just cannot see it.
2. Support teams solve the same issue again and again. Each agent starts from zero. Already Solved gives the whole desk one shared memory, powered by Meko.
3. Raka opens the ticket and searches shared memory before solving. Five past fixes come back, each with a relevance score. The top match is the Safari checkout fix.
4. Every match carries its full decision trace. Symptoms, diagnosis, the fix that worked, and how it was verified. No guessing.
5. One click applies the proven fix and drafts the reply from the trace. Raka edits one line for this customer, then sends. Memory assists the agent. It does not replace the agent.
6. Now the part that matters. Maya gets a similar ticket in her own queue. She finds the fix Raka stored, marked as cross-agent reuse. One agent learned it. Every agent knows it.
7. When two stored fixes disagree, the desk says so. It shows both fixes side by side and asks which one stands. The choice is written into the trace.
8. The dashboard counts only real resolves. Reuse rate and minutes saved come from the session log, never from a script. A real tester resolved a genuine checkout ticket from memory in under one minute.
9. The test suite passes, the live loop runs against real Meko, and the desk is open for you to try. Solve it once. Never solve it twice.

## On-screen proof card

Use exact output from recording day. Current recorded proof at package
preparation:

- npm test: 84 pass, 0 fail, 1 skip.
- Playwright mock QA: 64/64 pass, desktop and mobile.
- Live desk: real Meko search, apply, send, resolve, cross-agent reuse,
  and conflict choice shown in the capture.
- Tester evidence: one genuine tester across two sessions, best match
  0.66 and under one minute in the first, best match 0.35 and solved
  fresh in the second, 6.8 minutes saved in total. Matches below 0.50
  relevance are marked weak. Label one tester, not a pilot.

If any number changes before recording, the proof card and narration
must change with it. Do not carry a number from this file into the
export without checking the recording-day source.

## Shot list

See docs/storyboard.md for timing, capture setup, subtitle band,
assets, and QA. The short shot order is queue, two-agent switcher,
search, trace, apply and send, Maya cross-agent reuse, conflict choice,
dashboard and tester evidence, proof card, live queue close.

## Subtitle rule

Subtitles equal narration word for word, maximum two lines, dedicated
bottom band, no lower-third inside the subtitle band, readable at phone
size.

Current state note: the published video was recorded before the third tester session on 22 Dec 2026, so its dashboard shot shows 2 resolved tickets and 50% reuse. The live dashboard now shows 3 resolved tickets, 1 from memory and 2 fresh, 33% reuse, and 6.8 minutes saved. Current proof is npm test 93 pass with 1 skip and Playwright mock QA 80/80. The published video also predates the per-session sandbox and decision packet artifacts, so the final re-render must show My sandbox, Hosted evidence read-only proof, and a packet read back from Meko.
