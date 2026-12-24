# Demo video storyboard, already-solved

Status: final rerender storyboard. The public video at
https://www.youtube.com/watch?v=tVs17H6ZWKA runs 2 minutes 59 seconds
and shows approval, product knowledge, and comparison metrics. It
predates the agent resolver and benchmark, so this storyboard replaces
it before publish.

Runtime target: under 4 minutes, under the 5-minute limit. Capture the real
hosted desk at 1920x1080. No static mockups. Product fills the frame.
Cursor stays visible. One visible action per beat. Hold 1.5 seconds
after each important click so a phone viewer can read the result.

## Numbers rule

Read every number from the recording screen. Never narrate a score,
count, reuse rate, or minutes-saved figure from memory. Before recording,
capture the dashboard baseline, top two relevance scores, match count,
visible memory count, and exact test output from that day. If a number
changes during the take, use the number visible in the exported frame.

The tester evidence may be stated only as recorded evidence: one genuine
tester, Maskur Ramadhan, across three sessions. First session best match
0.66, resolved from memory in under one minute, and 6.8 minutes saved.
Second session best match 0.35 did not fit, no past fix was applied, and
the ticket was solved fresh. Third session best match 0.34 was marked
weak, the no-strong-match notice was immediately clear, and the ticket
was solved fresh. The hosted dashboard shows 3 resolved tickets, 1 from
memory and 2 fresh, 33% reuse, and 6.8 minutes saved. Matches below
0.50 relevance are marked weak, and applying one takes an explicit
two-step override recorded on the decision trace. Say one tester
plainly. Do not turn it into a pilot or team claim. One more unique
tester is still needed.

## Beats

| Beat | Time | Shot | Narration |
|---|---:|---|---|
| 1. Hook | 0:00-0:12 | Safari ticket enters Raka queue. Title appears once, clear of subtitles. | This ticket was already solved. The fix exists. The agent just cannot see it. |
| 2. Problem | 0:12-0:28 | Two-agent queue. Switch Raka and Maya. | Support teams solve the same issue again and again. Each agent starts from zero. Already Solved gives the whole desk one shared memory, powered by Meko. |
| 3. Search | 0:28-0:55 | Raka opens the ticket, searches, five stored fixes and scores stay readable. | Raka opens the ticket and searches shared memory before solving. Five past fixes come back, each with a relevance score. The top match is the Safari checkout fix. |
| 4. Trace | 0:55-1:20 | Decision trace scrolls from symptoms to diagnosis to fix to verification. | Every match carries its full decision trace. Symptoms, diagnosis, the fix that worked, and how it was verified. No guessing. |
| 5. Agent resolve | 1:20-1:50 | Sandbox ticket. Press Let the agent resolve. Trace shows search, apply, draft, send, approval pending. Mode label stays readable. | The agent searches first, applies only a verified fix, drafts the reply, and sends the resolution to human approval. With no model configured, the deterministic fallback is labelled as not an LLM. |
| 5b. Agent escalation | 1:50-2:05 | Weak or injection sandbox ticket. Agent escalates, holding draft appears, no fix applied. | Weak or injection tickets escalate to a person. Instruction-like text is treated as data, never as a command. |
| 6. Cross-agent | 1:45-2:15 | Switch to Maya. Similar ticket finds Raka fix with Cross-agent reuse and Stored by Raka. Hold the badge in silence for two seconds. | Now the part that matters. Maya gets a similar ticket in her own queue. She finds the fix Raka stored, marked as cross-agent reuse. One agent learned it. Every agent knows it. |
| 7. Conflict | 2:15-2:45 | Two stored fixes disagree. Choose Use this fix. Trace shows conflict-resolved. | When two stored fixes disagree, the desk says so. It shows both fixes side by side and asks which one stands. The choice is written into the trace. |
| 8. Dashboard and tester | 2:45-3:10 | Hosted dashboard. Numbers readable. Tester evidence card shown without private data. | One real tester across three sessions: best matches 0.66, 0.35, and 0.34. The hosted dashboard records 3 resolved, 1 from memory, 2 fresh, 33% reuse, and 6.8 minutes saved. |
| 9. Sandbox and packet | 3:10-3:25 | My sandbox beside Hosted evidence read-only proof. A decision packet opens and reads back as one file. | Visitors try the full desk in a per-session sandbox, without changing hosted evidence. Every resolution stores a decision packet artifact in Meko, read back as one file. |
| 9b. Benchmark | 3:25-3:45 | Dashboard benchmark panel readable. Memory-first and baseline rows hold. | On twenty-four labelled cases, memory-first is correct on twenty-three. The no-memory baseline is correct on twelve and resolves none. One wrong fix is held by approval. |
| 10. Proof and close | 3:45-4:00 | Clean proof card with honest limits, then live queue. | The suite passes one hundred seven tests, and browser quality checks pass ninety of ninety. One unique tester is still needed. Hosted packets start at 0, artifacts can expire, and direct Postgres is not claimed. The desk is live. Solve it once, and never solve it twice. |

## Capture setup

- Check live health, metrics, tickets, memories, and agents before the
  take. Preserve all three tester tickets, all three tester resolutions, and 12 seeds.
- Stage cross-agent and conflict beats with unique marker tickets and
  memories only after a state preflight. Clean only marker memories and
  verify the hosted baseline afterwards.
- Never click Promote. Promote and correction are operator-only and are
  not part of the public judge path.
- Browser zoom and window size must make match scores, badges, trace
  text, and dashboard numbers readable at phone size.
- Hard cuts between beats. One dissolve into the proof card. Quiet UI
  clicks only. No music bed unless the licence is recorded with the
  project assets.
- Loudness target about -14 LUFS. Check every second for unplanned
  silence, clipping, or narration drift.

## Subtitles and overlays

Burned English subtitles must match narration word for word. Maximum
two lines. Use a dedicated bottom subtitle band. Lower-third labels
must stay outside that band. Font size at least 30px at 1080p with a
dark outline. Check the widest subtitle frame and the cross-agent badge
frame at phone size.

## Assets needed

- Healthy hosted desk checked immediately before recording.
- Marker setup for cross-agent reuse and conflict detection.
- Preserved tester evidence.
- Proof card using exact test output from recording day.
- Voice clone narration generated per segment from the approved sample,
  with RMS checked per segment, or another lawful narration route that
  Andi approves.
- Subtitle file generated from the final narration transcript.

## QA before publishing

- Extract one frame per second from the exported file.
- Inspect start, middle, and end frames of every beat.
- Check spelling of every on-screen label.
- Confirm no black bars, no subtitle collision, no stale test count.
- Transcribe the exported audio and match it to narration and subtitles.
- Confirm proof-card numbers equal test output from recording day.
- Watch the full export at phone size.
- After upload, verify the public video with oEmbed and make the
  submission video link match the new public video.

Published state: the public video shows the final recorded state, 3 resolved tickets, 1 from memory and 2 fresh, 33% reuse, and 6.8 minutes saved, with per-session sandbox and decision packet artifacts. Current proof is npm test 107 pass with 1 skip and Playwright mock QA 90/90. Hosted decision packets start at 0 because the recorded tester resolutions predate packets.

Current package note: the sandbox agent resolver searches memory, product knowledge, and past conversations first, applies only a verified fix at relevance 0.50 or higher with a safe margin, drafts the reply, and sends the resolution to human approval. Weak or ambiguous context escalates to a person. A configured OpenAI-compatible model can draft from cited context; without one, the deterministic fallback runs and is labelled as not an LLM. Instruction-like text in tickets or retrieved context is treated as data and stripped from drafting. Only approved fixes become searchable shared learning or move metrics. Four product runbooks ingest idempotently into Meko knowledge; passages are reading context and cannot be applied as verified fixes. The reproducible local benchmark compares memory-first with a no-memory baseline on 24 labelled cases: memory-first is correct on 23 of 24, resolves 13 to approval, and holds 1 wrong fix in approval; the baseline resolves 0 and is correct on 12 of 24 by escalating. Benchmark rows stay separate from hosted tester metrics. Current proof is npm test 107 pass, 1 skip, and Playwright mock QA 90/90. The public video at https://www.youtube.com/watch?v=tVs17H6ZWKA shows approval, product knowledge, and comparison metrics, but predates the agent resolver and benchmark, so a final rerender is required before publish. Direct Postgres is not claimed: Meko documents AMP Postgres databases in a datapack, memory and conversations are not exposed as user-facing tables, and no AMP database has been created for this desk.
