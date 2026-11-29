# Video script: already-solved demo video

- Product: already-solved, a memory-first support desk
- Event: ContextCon 2027, Final Demo Day
- Format: 16:9, 1080p, target 2:30 to 3:00, hard limit under 5 minutes
- Total runtime: 2 minutes 52 seconds (172 seconds)
- Total narration: 301 words, about 120.4 seconds spoken at 150 words per minute
- Remaining runtime: about 56.0 seconds of picture time, reading time, clicks, holds, and the 2-second silence in Segment 11
- Narration: English, in Andi's cloned voice. Short simple sentences, written for the ear.
- Subtitles: English, identical to the narration, word for word. See the subtitle text below.
- Footage: 100 percent real screen recordings of the working product. No AI-generated video clips.
- Source of truth: `docs/pitch.md`, `docs/slides.md` Slide 5, `docs/qa-report.md`, `docs/BRAND.md`, `docs/storyboard.md`.
- Status: Script gate, paired with the storyboard. Awaiting director approval. Nothing is recorded, rendered, or generated yet.

## How to read this file

- One numbered segment per shot. Segment numbers match the shot numbers in `docs/storyboard.md`.
- Each segment lists the shot time, the narration as spoken, the word count, the estimated spoken time at 150 words per minute, the on-screen text for that shot, and the subtitle text.
- The subtitle text is identical to the narration for every segment. Numbers in subtitles are written as spoken: "0.75", "100 percent", "25 of 25".
- The narrator says the 7-minute baseline sentence in Segment 10 in the same breath as the dashboard numbers, with no cut between them. That sentence is never separated from the numbers in the edit.
- The narrator says the demo data line once, in Segment 4, plainly: "These are demo tickets."
- The conversation log is never mentioned. No segment opens it, describes it, or promises it.

## Full narration script

### Segment 1, Shot 1, 0:00-0:06, Hook

Narration: "This ticket was already solved."

- Word count: 5
- Spoken time at 150 words per minute: 2.0 seconds
- Shot time: 6 seconds. The extra 4 seconds are the hold on the match card.
- On-screen text: overlay, lower third: "Already solved."
- Subtitle text: "This ticket was already solved."

### Segment 2, Shot 2, 0:06-0:12, Title

Narration: "This is already-solved. Solve it once. Never solve it twice."

- Word count: 10
- Spoken time at 150 words per minute: 4.0 seconds
- Shot time: 6 seconds. The extra 2 seconds are the hold on the title card.
- On-screen text: "already-solved" / "Solve it once. Never solve it twice." / "Andi Pangeran Maulana, Andi's Team" / "https://github.com/andiPangeranm142/already-solved"
- Subtitle text: "This is already-solved. Solve it once. Never solve it twice."

### Segment 3, Shot 3, 0:12-0:24, Who and pain

Narration: "Support teams solve the same issue twice. Then ten times. Then fifty times. Each time, the agent starts from zero."

- Word count: 20
- Spoken time at 150 words per minute: 8.0 seconds
- Shot time: 12 seconds. The extra 4 seconds are the slow scroll through the queue.
- On-screen text: overlay, lower third: "For a support lead with 3 to 10 agents."
- Subtitle text: "Support teams solve the same issue twice. Then ten times. Then fifty times. Each time, the agent starts from zero."

### Segment 4, Shot 4, 0:24-0:39, Beat 1, a repeat ticket arrives

Narration: "Here is the queue. A new ticket just arrived. Checkout button does nothing on Safari. It comes from Northwind Retail, by email. These are demo tickets. The team solved this one a month ago."

- Word count: 34
- Spoken time at 150 words per minute: 13.6 seconds
- Shot time: 15 seconds. The extra 1.4 seconds are the click to open and the 4-second hold on the opened ticket.
- On-screen text: ticket title "Checkout button does nothing on Safari", customer "Northwind Retail", channel "email", badge "Demo data". No added overlay.
- Subtitle text: "Here is the queue. A new ticket just arrived. Checkout button does nothing on Safari. It comes from Northwind Retail, by email. These are demo tickets. The team solved this one a month ago."

### Segment 5, Shot 5, 0:39-0:59, Beat 2, memory search finds the past fix

Narration: "The desk searches Meko shared memory. It finds five matches. The top match is seed-01, the Safari checkout fix, at about 0.75. The next best scores 0.39."

- Word count: 27
- Spoken time at 150 words per minute: 10.8 seconds
- Shot time: 20 seconds. The extra 7.6 seconds are the search and the 8-second hold on the two scores so the viewer can read them.
- On-screen text: match card "seed-01", relevance "~0.75", second match "0.39". Overlay, lower third, after the scores land: "5 matches. Top match: seed-01."
- Subtitle text: "The desk searches Meko shared memory. It finds five matches. The top match is seed-01, the Safari checkout fix, at about 0.75. The next best scores 0.39."

### Segment 6, Shot 6, 0:59-1:19, Beat 3 part 1, read the trace

Narration: "Here is the decision trace. Safari blocks third-party cookies by default. That breaks the payment iframe session. The fix sets SameSite None, Secure, on the session cookie, plus a Safari fallback redirect."

- Word count: 32
- Spoken time at 150 words per minute: 12.8 seconds
- Shot time: 20 seconds. The extra 7.2 seconds are the slow scroll and the 3-second holds on the diagnosis node and the fix node.
- On-screen text: trace nodes: diagnosis "Safari blocks third-party cookies by default, which breaks the payment iframe session." Fix: "Set SameSite=None; Secure on the session cookie, plus a Safari fallback redirect."
- Subtitle text: "Here is the decision trace. Safari blocks third-party cookies by default. That breaks the payment iframe session. The fix sets SameSite None, Secure, on the session cookie, plus a Safari fallback redirect."

### Segment 7, Shot 7, 1:19-1:34, Beat 3 part 2, apply the fix

Narration: "I click Apply this fix. The desk drafts the reply from the trace. The draft carries the stored fix, word for word."

- Word count: 22
- Spoken time at 150 words per minute: 8.8 seconds
- Shot time: 15 seconds. The extra 6.2 seconds are the click and the 5-second hold on the filled draft.
- On-screen text: button "Apply this fix". Draft reply with the stored fix. Overlay, lower third: "The draft comes from the trace."
- Subtitle text: "I click Apply this fix. The desk drafts the reply from the trace. The draft carries the stored fix, word for word."

### Segment 8, Shot 8, 1:34-1:46, Beat 3 part 3, adapt the draft and send it

Narration: "I edit one line for this customer. Then I send it. The agent adapts the fix. The memory does not replace the agent."

- Word count: 23
- Spoken time at 150 words per minute: 9.2 seconds
- Shot time: 12 seconds. The extra 2.8 seconds are the real-speed typing and the 3-second hold on the sent state.
- On-screen text: the edited line, visible as typed. Sent state.
- Subtitle text: "I edit one line for this customer. Then I send it. The agent adapts the fix. The memory does not replace the agent."

### Segment 9, Shot 9, 1:46-2:02, Beat 4 part 1, resolve and store it back

Narration: "I read the trace once more. Then I mark it resolved and store it back into Meko, with its full trace. The next agent will find this fix too."

- Word count: 29
- Spoken time at 150 words per minute: 11.6 seconds
- Shot time: 16 seconds. The extra 4.4 seconds are the 6-second read before the click and the 5-second hold on the stamp. This shot is deliberately slow. It is the main guard against the minutes-saved warning.
- On-screen text: button "Mark resolved and store". Stamp: "Solved from memory".
- Subtitle text: "I read the trace once more. Then I mark it resolved and store it back into Meko, with its full trace. The next agent will find this fix too."

### Segment 10, Shot 10, 2:02-2:19, Beat 4 part 2, dashboard moves

Narration: "The dashboard moves from 0 to 1 resolved. Reuse rate is 100 percent. And 5.3 minutes saved. That 5.3 minutes is the 7-minute baseline minus this fast demo run's 1.7-minute handle time."

- Word count: 32
- Spoken time at 150 words per minute: 12.8 seconds
- Shot time: 17 seconds. The extra 4.2 seconds are the click to the dashboard and the cursor moving down the three numbers in order.
- On-screen text: dashboard hero number "100%". Rows: "Resolved 0 to 1", "Minutes saved 5.3". Overlay for the full shot: "5.3 minutes saved = 7-minute baseline minus 1.7-minute handle time."
- Subtitle text: "The dashboard moves from 0 to 1 resolved. Reuse rate is 100 percent. And 5.3 minutes saved. That 5.3 minutes is the 7-minute baseline minus this fast demo run's 1.7-minute handle time."
- Honesty note: the baseline sentence is in this same segment, in the same breath as the numbers, with no cut between them. The edit must never split this segment, and the baseline overlay must stay on screen for the full shot. The formula is per spec and disclosed in the README: baseline 7 minutes, per-ticket savings clamped at zero, computed from the session log, never hardcoded.

### Segment 11, Shot 11, 2:19-2:36, Wow moment, the loop closes

Narration: "Now watch the loop close. I open a second identical ticket. It finds the memory we just stored. A repeat ticket starts from the fix that worked."

- Word count: 27
- Spoken time at 150 words per minute: 10.8 seconds
- Shot time: 17 seconds. The extra 6.2 seconds are the click to open the second ticket and the 2-second silence after the line "It finds the memory we just stored." During that silence the picture holds on the match card, with no narration, no click, and no ambience.
- On-screen text: match card for the newly stored memory. Overlay, lower third, after the silence: "The loop closes."
- Subtitle text: "Now watch the loop close. I open a second identical ticket. It finds the memory we just stored. A repeat ticket starts from the fix that worked."

### Segment 12, Shot 12, 2:36-2:46, Proof

Narration: "The loop is proven live. Tests pass 25 of 25. Playwright passes 22 of 22, with zero console errors."

- Word count: 19
- Spoken time at 150 words per minute: 7.6 seconds
- Shot time: 10 seconds. The extra 2.4 seconds are the three ledger rows appearing one at a time, 1 second apart.
- On-screen text: "Proven live." / "npm test: 25 of 25" / "Playwright: 22 of 22" / "Console errors: 0"
- Subtitle text: "The loop is proven live. Tests pass 25 of 25. Playwright passes 22 of 22, with zero console errors."

### Segment 13, Shot 13, 2:46-2:56, Close, one call to action

Narration: "Try it on your own support inbox. Free tier, one command, your own datapack. Solve it once. Never solve it twice."

- Word count: 21
- Spoken time at 150 words per minute: 8.4 seconds
- Shot time: 10 seconds. The extra 1.6 seconds are the hold on the repo URL so it can be read and typed.
- On-screen text: "Solve it once. Never solve it twice." / "https://github.com/andiPangeranm142/already-solved" / "Try it on your own support inbox. Free tier, one command, your own datapack."
- Subtitle text: "Try it on your own support inbox. Free tier, one command, your own datapack. Solve it once. Never solve it twice."

## Totals

| Segment | Shot time | Words | Spoken time at 150 wpm |
|---|---|---|---|
| 1 | 6 sec | 5 | 2.0 sec |
| 2 | 6 sec | 10 | 4.0 sec |
| 3 | 12 sec | 20 | 8.0 sec |
| 4 | 15 sec | 34 | 13.6 sec |
| 5 | 20 sec | 27 | 10.8 sec |
| 6 | 20 sec | 32 | 12.8 sec |
| 7 | 15 sec | 22 | 8.8 sec |
| 8 | 12 sec | 23 | 9.2 sec |
| 9 | 16 sec | 29 | 11.6 sec |
| 10 | 17 sec | 32 | 12.8 sec |
| 11 | 17 sec | 27 | 10.8 sec |
| 12 | 10 sec | 19 | 7.6 sec |
| 13 | 10 sec | 21 | 8.4 sec |
| Total | 172 sec, 2 min 52 sec | 301 | 120.4 sec |

Total runtime is 2 minutes 52 seconds, inside the 2:30 to 3:00 target and under the 5-minute limit. Spoken time is 120.4 seconds. The other 51.6 seconds are picture holds, reading time, clicks, and the 2-second silence in Segment 11. If the recorded narration runs slower than 150 words per minute, the picture holds shrink first. No segment is cut and no shot is dropped to fit the time.

## Subtitle text, complete

The subtitle text below is identical to the narration, segment by segment. It is the text for `video-subtitles.srt`, one cue per segment, timed to the spoken audio.

1. This ticket was already solved.
2. This is already-solved. Solve it once. Never solve it twice.
3. Support teams solve the same issue twice. Then ten times. Then fifty times. Each time, the agent starts from zero.
4. Here is the queue. A new ticket just arrived. Checkout button does nothing on Safari. It comes from Northwind Retail, by email. These are demo tickets. The team solved this one a month ago.
5. The desk searches Meko shared memory. It finds five matches. The top match is seed-01, the Safari checkout fix, at about 0.75. The next best scores 0.39.
6. Here is the decision trace. Safari blocks third-party cookies by default. That breaks the payment iframe session. The fix sets SameSite None, Secure, on the session cookie, plus a Safari fallback redirect.
7. I click Apply this fix. The desk drafts the reply from the trace. The draft carries the stored fix, word for word.
8. I edit one line for this customer. Then I send it. The agent adapts the fix. The memory does not replace the agent.
9. I read the trace once more. Then I mark it resolved and store it back into Meko, with its full trace. The next agent will find this fix too.
10. The dashboard moves from 0 to 1 resolved. Reuse rate is 100 percent. And 5.3 minutes saved. That 5.3 minutes is the 7-minute baseline minus this fast demo run's 1.7-minute handle time.
11. Now watch the loop close. I open a second identical ticket. It finds the memory we just stored. A repeat ticket starts from the fix that worked.
12. The loop is proven live. Tests pass 25 of 25. Playwright passes 22 of 22, with zero console errors.
13. Try it on your own support inbox. Free tier, one command, your own datapack. Solve it once. Never solve it twice.

## On-screen text, complete

- Shot 1: "Already solved."
- Shot 2: "already-solved" / "Solve it once. Never solve it twice." / "Andi Pangeran Maulana, Andi's Team" / "https://github.com/andiPangeranm142/already-solved"
- Shot 3: "For a support lead with 3 to 10 agents."
- Shot 4: ticket title, customer, channel, and "Demo data" badge, as shown in the live app. No added overlay.
- Shot 5: "seed-01", "~0.75", "0.39", "5 matches. Top match: seed-01."
- Shot 6: trace diagnosis and fix text, as shown in the live app.
- Shot 7: "Apply this fix", draft reply, "The draft comes from the trace."
- Shot 8: the edited line, as typed in the live draft. Sent state.
- Shot 9: "Mark resolved and store", "Solved from memory".
- Shot 10: "100%", "Resolved 0 to 1", "Minutes saved 5.3", "5.3 minutes saved = 7-minute baseline minus 1.7-minute handle time."
- Shot 11: match card for the newly stored memory, "The loop closes."
- Shot 12: "Proven live." / "npm test: 25 of 25" / "Playwright: 22 of 22" / "Console errors: 0"
- Shot 13: "Solve it once. Never solve it twice." / "https://github.com/andiPangeranm142/already-solved" / "Try it on your own support inbox. Free tier, one command, your own datapack."

## Numbers used, with sources

Every number in this script comes from the QA report or the pitch. Nothing is invented. No customer, quote, or testimonial is invented.

- Seed-01 relevance about 0.75, next best 0.39, 5 matches (recorded video run 6). Exact live figures: seed-01 0.7365, next best 0.3255, live re-verification; seed-01 0.7470 in the `npm test` live happy path. Source: `docs/qa-report.md`.
- Dashboard: the video's recorded demo run shows 0 to 1 resolved, reuse rate 100 percent, 5.3 minutes saved with a 1.7-minute handle time. An earlier live end-to-end run showed 7 minutes saved with a 0-minute handle time; the Playwright run showed 6.8 minutes saved with a 0.2-minute handle time. Formula: 7-minute baseline minus handle minutes, per-ticket savings clamped at zero, computed from the session log. Source: `docs/qa-report.md`.
- Tests: `npm test` 25 of 25 pass, Playwright 22 of 22 pass, 0 console errors. Source: `docs/qa-report.md`.
- Demo data: 12 seeded resolutions, labelled "Demo data". The script says so once, plainly, in Segment 4. Source: `docs/pitch.md`.
- Median handle time about 7 minutes, the baseline: DXA and CMP 2026 data, via doitify.com. Source: `docs/pitch.md`.
- The ticket, customer, and fix are the pitch demo ticket: "Checkout button does nothing on Safari", Northwind Retail, seed-01. Source: `docs/pitch.md`.

## Voice direction

- Voice: Andi's cloned voice, one WAV per segment, generated from this script.
- Delivery: calm and plain, matching the brand voice. Short sentences, natural pauses at each full stop. No rush on the numbers. Read "0.75" slowly, as "zero point seven five". Read "100 percent" as written. Read the baseline sentence in Segment 10 at the same pace as the numbers before it, in one breath, with no pause that lets the edit split it.
- The 2-second silence in Segment 11 sits after "It finds the memory we just stored." It is silence in the narration track, not a missing line. The subtitle cue for Segment 11 covers the full spoken lines only, and does not extend a subtitle across the silence as if words were spoken there. Time the cue to the audio, not to the shot.

## Approval

- Script gate, paired with the storyboard. **APPROVED by the director (coordinator) 29 Nov 2026, with one revision applied by the director:** Segment 5 narration dropped its opening line "I open the ticket." (the ticket is already opened in Shot 4) — totals updated to 300 words, 120.0 sec spoken. No other changes. Production may start. Do not record, render, or generate until the director approves this file and `docs/storyboard.md`.
