# Storyboard: already-solved demo video

- Product: already-solved, a memory-first support desk
- Event: ContextCon 2027, Final Demo Day
- Format: 16:9, 1080p, target 2:30 to 3:00, hard limit under 5 minutes
- Planned runtime: 2 minutes 56 seconds (176 seconds), 13 shots
- Narration: English, in Andi's cloned voice. Short simple sentences, written for the ear. 300 words, about 120 seconds spoken.
- Subtitles: English, burned in, identical to the narration. See the subtitle spec below.
- Footage: 100 percent real screen recordings of the working product. No AI-generated video clips. Zero video budget used. No generated clip is planned, ordered, or needed.
- Source of truth: `docs/pitch.md` (4 demo beats), `docs/slides.md` Slide 5 cue card, `docs/qa-report.md` (verified numbers and the two warnings), `docs/BRAND.md` (voice and banned words), `docs/design-system.md` (paper ledger tokens).
- Status: Storyboard gate. Awaiting director approval. Nothing is recorded, rendered, or generated yet.

## Beat table

Hook first, then who and pain, then the flow at one click per beat, then the wow moment, then one call to action. The hook shows the payoff before the setup: a second identical ticket finds the memory the team just stored, and the dashboard reads 100 percent reuse. The middle follows the pitch beats in order: queue, new repeat ticket, Meko search with relevance about 0.75, trace spine, Apply this fix, adapt the draft, send the reply, resolve and store back, dashboard moves from 0 to 1 resolved with 5.3 minutes saved, then the second identical ticket closes the loop. The close carries one call to action only: the repo URL.

## Visual language for title cards and overlays

- Paper background #FBF7EF, ink text #1C1917, terracotta accent #C2410C, good green #15803D for resolved states only.
- Type: Calistoga for headlines and the wordmark, Inter for body, labels, and data. Data uses Inter with tabular numerals.
- Thin line rules #E7DFD3. No gradient, no dark navy, no card-grid wallpaper, no mascot, no stock photo.
- Logo mark: the wordmark in Calistoga plus the two-ticket mark, two overlapping ticket shapes where the second is a lighter echo of the first, in terracotta on paper.
- Overlays are short, plain, and on screen long enough to read. An overlay never covers the score, the fix text, or the button being clicked.
- Lower-third style: one short line in Inter, ink on paper, bottom left, with a thin terracotta rule above it. Used only where the table names it.

## Shot list

Durations sum to 176 seconds. Transitions are hard cuts unless the table says dissolve. A hard cut means continuous time in the same session. A dissolve means a short time jump inside the same session, never a different take pretending to be one session.

| Shot | Purpose | Duration | Transition | Screen and interaction | Cursor path | On-screen text | Narration it pairs with |
|---|---|---|---|---|---|---|---|
| 1 | Hook: show the payoff first. A repeat ticket finds stored memory. | 0:00-0:06, 6 sec | Cold open, no fade in | Live app, ticket detail view of the second identical ticket. Search results already on screen. Top match is the memory stored in Shot 9, relevance visible. No click in this shot. The picture is the proof before any setup. | Cursor rests on the top match card. No movement. | Overlay, lower third: "Already solved." | Segment 1: "This ticket was already solved." |
| 2 | Title card: name, tagline, presenter. | 0:06-0:12, 6 sec | Hard cut from Shot 1 | Full-screen paper title card, built in the edit from the design tokens, not a screen recording. Wordmark "already-solved" in Calistoga, tagline below in Inter, two-ticket mark beside the wordmark, repo URL small at the bottom. | No cursor. Static card. | "already-solved" / "Solve it once. Never solve it twice." / "Andi Pangeran Maulana, Andi's Team" / "https://github.com/andiPangeranm142/already-solved" | Segment 2: "This is already-solved. Solve it once. Never solve it twice." |
| 3 | Who it is for and the pain it removes. | 0:12-0:24, 12 sec | Hard cut | Live app, queue view, left-rail ledger, newest first. The queue is loaded with the seeded tickets. No click. Slow scroll down the queue by one screen, then stop. Health dot "Memory connected" visible in the top bar. | Cursor rests on the queue header. No click. | Overlay, lower third: "For a support lead with 3 to 10 agents." | Segment 3: "Support teams solve the same issue twice. Then ten times. Then fifty times. Each time, the agent starts from zero." |
| 4 | Beat 1: a repeat ticket arrives. | 0:24-0:39, 15 sec | Hard cut | Live app, queue view. The new ticket "Checkout button does nothing on Safari" sits at the top of the queue, customer Northwind Retail, channel email, "Demo data" badge visible. One click: open the ticket. Hold on the opened ticket detail for 4 seconds so the title, customer, and badge can be read. | Cursor moves from the queue header to the new ticket row, pauses 1 second, clicks to open. Then rests on the ticket title. | Ticket title, customer, and "Demo data" badge are the on-screen text. No added overlay. | Segment 4: "Here is the queue. A new ticket just arrived. Checkout button does nothing on Safari. It comes from Northwind Retail, by email. These are demo tickets. The team solved this one a month ago." |
| 5 | Beat 2: memory search finds the past fix. | 0:39-0:59, 20 sec | Hard cut | Live app, ticket detail view. One click: Search, or results already on screen if the search runs on open. Show 5 matches. Top match seed-01, the Safari checkout fix, relevance about 0.75. Next best 0.39. Hold the results on screen for at least 8 seconds after the numbers appear so the viewer can read both scores. | Cursor moves to the Search button, clicks once, then moves to the relevance score next to seed-01 and rests there. | Match card: "seed-01" and relevance "~0.75". Second match relevance "0.39". Overlay, lower third, after the scores land: "5 matches. Top match: seed-01." | Segment 5: "The desk searches Meko shared memory. It finds five matches. The top match is seed-01, the Safari checkout fix, at about 0.75. The next best scores 0.39." |
| 6 | Beat 3, part 1: read the trace. | 0:59-1:19, 20 sec | Hard cut | Live app, ticket detail view, decision-trace spine. Slow scroll top to bottom through the spine. Pause 3 seconds on the diagnosis node, then 3 seconds on the fix node. The spine draws its nodes in sequence at 200 ms per node, as built. No click in this shot. Reading time is the point. | Cursor follows the scroll, rests on the diagnosis node, then moves down and rests on the fix node. No click. | Trace nodes: diagnosis "Safari blocks third-party cookies by default, which breaks the payment iframe session." Fix: "Set SameSite=None; Secure on the session cookie, plus a Safari fallback redirect." | Segment 6: "Here is the decision trace. Safari blocks third-party cookies by default. That breaks the payment iframe session. The fix sets SameSite None, Secure, on the session cookie, plus a Safari fallback redirect." |
| 7 | Beat 3, part 2: apply the fix, draft the reply. | 1:19-1:34, 15 sec | Hard cut | Live app, ticket detail view. One click: "Apply this fix". The draft fills with the stored fix. Hold the filled draft on screen for 5 seconds so the viewer can see the fix text carried into the reply. | Cursor moves to "Apply this fix", clicks once, then rests on the draft text. | Button "Apply this fix". Draft reply with the stored fix. Overlay, lower third: "The draft comes from the trace." | Segment 7: "I click Apply this fix. The desk drafts the reply from the trace. The draft carries the stored fix, word for word." |
| 8 | Beat 3, part 3: adapt the draft, send it. | 1:34-1:46, 12 sec | Hard cut | Live app, ticket detail view, draft reply. One visible edit: change one line for this customer, typed slowly enough to read. Then one click: Send. Show the sent state for 3 seconds. | Cursor moves into the draft, clicks at the line to edit, types the edit, then moves to Send and clicks once. | The edited line, visible as typed. Sent state. | Segment 8: "I edit one line for this customer. Then I send it. The agent adapts the fix. The memory does not replace the agent." |
| 9 | Beat 4, part 1: resolve and store it back. Paced realistically. | 1:46-2:02, 16 sec | Hard cut | Live app, ticket detail view. The agent reads the trace once more on screen for 6 seconds before any click. Then one click: "Mark resolved and store". Hold the stored state, with the "Solved from memory" stamp, for 5 seconds. This shot is deliberately slow. It is the main guard against the minutes-saved warning: visible work before the resolve click, not a 2-second click-through. | Cursor rests on the trace for 6 seconds, then moves slowly to "Mark resolved and store" and clicks once. Then rests on the stamp. | Button "Mark resolved and store". Stamp: "Solved from memory". | Segment 9: "I read the trace once more. Then I mark it resolved and store it back into Meko, with its full trace. The next agent will find this fix too." |
| 10 | Beat 4, part 2: dashboard moves. Baseline said in the same breath. | 2:02-2:19, 17 sec | Hard cut | Live app, dashboard view. One click: open the dashboard. Point at each number as it is read: 0 to 1 resolved, reuse rate 100 percent, 5.3 minutes saved. The baseline sentence is spoken in the same segment, with no cut between the numbers and the caveat, and the baseline formula stays on screen as an overlay for the full shot. | Cursor moves to the dashboard tab, clicks once, then moves down the three numbers in order and rests on minutes saved. | Dashboard hero number: reuse rate "100%". Rows: "Resolved 0 to 1", "Minutes saved 5.3". Overlay, full shot: "5.3 minutes saved = 7-minute baseline minus 1.7-minute handle time." | Segment 10: "The dashboard moves from 0 to 1 resolved. Reuse rate is 100 percent. And 5.3 minutes saved. That 5.3 minutes is the 7-minute baseline minus this fast demo run's 1.7-minute handle time." |
| 11 | Wow moment: the loop closes on the second ticket. | 2:19-2:36, 17 sec | Hard cut | Live app, queue view, then ticket detail view. One click: open the second identical ticket. Search results show the memory just stored in Shot 9. Hold the match on screen. Two seconds of silence inside this shot: after the line "It finds the memory we just stored", the narration stops for 2 seconds while the picture holds on the match card. That silence is the planned silence beat. | Cursor moves to the second identical ticket row, clicks to open, then rests on the new match card. No movement during the 2-second silence. | Match card for the newly stored memory. Overlay, lower third, after the silence: "The loop closes." | Segment 11: "Now watch the loop close. I open a second identical ticket. It finds the memory we just stored. A repeat ticket starts from the fix that worked." |
| 12 | Proof: tests pass, live against real Meko. | 2:36-2:46, 10 sec | Dissolve from Shot 11 | Full-screen paper card, built in the edit, same tokens as Shot 2. Three plain ledger rows, no chart: "npm test 25 of 25 pass", "Playwright 22 of 22 pass", "Console errors 0". No screen recording in this shot. It is the only non-product shot besides the title and close cards, and it stays because it proves the loop ran live. | No cursor. Static card. | "Proven live." / "npm test: 25 of 25" / "Playwright: 22 of 22" / "Console errors: 0" | Segment 12: "The loop is proven live. Tests pass 25 of 25. Playwright passes 22 of 22, with zero console errors." |
| 13 | Close: one call to action. | 2:46-2:56, 10 sec | Hard cut from Shot 12 | Full-screen paper card, same tokens. Tagline in Calistoga, repo URL in Inter in terracotta, two-ticket mark beside the tagline. Hold for the full 10 seconds so the URL can be read and typed. | No cursor. Static card. | "Solve it once. Never solve it twice." / "https://github.com/andiPangeranm142/already-solved" / "Try it on your own support inbox. Free tier, one command, your own datapack." | Segment 13: "Try it on your own support inbox. Free tier, one command, your own datapack. Solve it once. Never solve it twice." |

## Motion direction per shot

- Shot 1: locked frame on the match card. No zoom, no pan. The score is the motion: it is already on screen when the film opens.
- Shot 2: title card fades in from paper over 0.5 seconds, wordmark first, then tagline, then repo URL. Gentle settle, no bounce. Hold static.
- Shot 3: slow vertical scroll through the queue, one screen only, ease out, then a full stop. No fast scroll.
- Shot 4: hard cut to the queue, cursor glide to the new row, click, then a slow push-in on the opened ticket title. The push is a reframing in the edit, not a camera move during recording.
- Shot 5: results appear in place. Cursor glide to the score. Hold static for 8 seconds after the numbers land so the viewer can read 0.75 against 0.39.
- Shot 6: slow top-to-bottom scroll through the trace spine, with a 3-second hold on diagnosis and a 3-second hold on the fix. The spine nodes draw in sequence at 200 ms per node, as the product already does.
- Shot 7: hard cut to the draft. The draft fills in place after the click. Hold static for 5 seconds.
- Shot 8: typing is shown at real speed, one line only. No speed ramp. The Send click is a single deliberate move.
- Shot 9: the slowest shot in the film on purpose. Six seconds of reading before the click, slow cursor move, click, then a 5-second hold on the stamp. No cut inside the shot. The pace is the honesty device.
- Shot 10: hard cut to the dashboard. Cursor moves down the three numbers in order, one at a time. The baseline overlay fades in with the numbers and stays for the full shot.
- Shot 11: hard cut to the queue, click, hard cut to the match card. Hold static through the 2-second silence. The stillness is the wow moment.
- Shot 12: dissolve in from Shot 11. Three ledger rows appear one at a time, 1 second apart, top to bottom. Hold static.
- Shot 13: hard cut. Tagline and repo URL are already on screen. No entrance motion. Hold static for the full 10 seconds.

## Screen-prep checklist

Do every item before any take. Do not record until all items pass.

- [ ] Seed the 12 demo memories before recording. Run the seed step, then check the Memories list shows 12 seeded resolutions. The demo ticket is the Safari checkout repeat, seed-01, Northwind Retail, exactly as in the pitch.
- [ ] Start the app with one command (`npm start`) and one environment variable (`MEKO_API_KEY`). Check the queue loads. Do not open a terminal on camera at any point.
- [ ] App at hero state: queue loaded, newest first, health dot reads "Memory connected" in the top bar. The new ticket "Checkout button does nothing on Safari" is at the top of the queue.
- [ ] Fresh session state for the dashboard take: dashboard reads 0 resolved before Shot 9, so Shot 10 shows the move from 0 to 1 resolved. Reset the session log if a rehearsal take already resolved a ticket. Record Shots 1 and 11 only after Shot 9 has stored the new memory, or record them from a second session with the same stored memory, and check the match shown is the stored memory from this demo run.
- [ ] No login screen, no loading spinner, no empty state, no settings page, no code, no terminal, and no error on screen in any take. If any of these appears, stop the take and re-prep. Cut around it only if the state is already correct and the take is otherwise clean.
- [ ] Notifications silenced on the recording machine. Bookmarks bar hidden. Desktop clean. Only the app window is visible. Browser chrome is the plain app window, no extra tabs.
- [ ] "Demo data" badge visible on the demo ticket and in the seeded memory. The narrator says the tickets are demo data once, in Shot 4.
- [ ] Cursor path rehearsed per shot, from the table above. One click per beat. No wandering cursor, no double clicks, no clicks off target.
- [ ] The conversation log is NOT opened in any take. See the latency rule below.
- [ ] Record at 1920 by 1080, 30 frames per second. Record each shot as a separate take with 2 seconds of handle before and after, for clean cuts.
- [ ] After each take, check the frame: the score, the fix text, the button, and the stamp are readable at 1080p and still readable on a phone screen.

## How the two QA warnings are handled, shot by shot

### Warning 1: minutes-saved is sensitive to demo speed

QA found that scripted fast resolves show the full 7 minutes saved for seconds of work. Live end-to-end showed 7 minutes saved for 0 minutes of handle time. Playwright showed 6.8 minutes saved for 0.2 minutes of handle time. The formula is per spec and disclosed, but a fast video would over-claim.

- Shot 6: 20 seconds of reading the trace on camera. The work is visible before any fix is applied.
- Shot 7: 15 seconds, draft fills, then a 5-second hold. The draft is read, not flashed.
- Shot 8: 12 seconds, one line edited by hand at real typing speed, then Send. The edit is the point, and it takes visible time.
- Shot 9: 16 seconds, the slowest resolve in the film. Six seconds of reading the trace again before the click, then a slow cursor move, then the click, then a 5-second hold on the stamp. No 2-second click-through exists anywhere in the film.
- Shot 10: the baseline sentence is spoken in the same segment as the numbers, with no cut between them, and the formula "5.3 minutes saved = 7-minute baseline minus 1.7-minute handle time" stays on screen as an overlay for the full 17 seconds. The narrator says the caveat in the same breath as the numbers, exactly as the pitch does.
- Shot 12 does not repeat the minutes-saved number. It repeats only the test counts, so the saving is stated once, with its caveat, and never again without it.

### Warning 2: conversation-write latency, about 30 seconds

Meko writes conversation turns in the background. In QA the turn appeared 7.9 seconds after opening the log. In earlier runs it took about 25 to 35 seconds. The log polls every 5 seconds for up to 45 seconds. A waiting spinner or an empty log on camera would stall the film and read as a broken product.

- Chosen approach: cut the log beat entirely. No shot in this storyboard opens the conversation log. No shot shows the waiting state, the empty log, or a spinner. The trace spine is the proof on screen, and the sent state in Shot 8 plus the stamp in Shot 9 close the loop instead.
- Recording rule: do not open the log during any take, even between takes on camera. If a later cut ever needs the log, record it only after the turn has landed, off camera, and check the turn is visible in the frame before the take counts. That later shot is not in this storyboard and would need director approval as a new shot.
- The script never promises the log appears fast. It never mentions the log at all. The latency is disclosed in the README and the pitch objection notes, not in this video.

## Asset requirements

### Screen recordings to capture (exact flows, in record order)

Record in this order so the stored memory exists when Shots 1 and 11 need it. Each take is a separate file, 1920 by 1080, 30 frames per second, with 2 seconds of handle before and after.

- R1, Shot 4 and Shot 5, one continuous take if clean, else two takes: queue with the new ticket at the top, click to open, then Search, hold on the 5 matches with seed-01 at about 0.75 and next best 0.39.
- R2, Shot 6: ticket detail, slow scroll top to bottom through the trace spine, 3-second holds on diagnosis and fix.
- R3, Shot 7 and Shot 8, one continuous take if clean, else two takes: click "Apply this fix", hold the filled draft 5 seconds, edit one line at real typing speed, click Send, hold the sent state 3 seconds.
- R4, Shot 9: ticket detail, read the trace for 6 seconds, slow move, click "Mark resolved and store", hold the "Solved from memory" stamp 5 seconds.
- R5, Shot 10: dashboard view, click the dashboard tab, cursor down the three numbers in order, hold on minutes saved.
- R6, Shot 1 and Shot 11, after R4: queue, open the second identical ticket, hold on the search results showing the newly stored memory. Record this once and cut it into two places: the first 6 seconds become Shot 1, the full hold becomes Shot 11. Check the match shown is the memory stored in R4.
- R7, Shot 3: queue view, slow scroll down one screen, stop. No click.
- Still frames for the edit: one clean frame of the queue, one of the match card, one of the dashboard, kept as reference for the title and close cards only. No still is ever presented as live product footage.

### Narration segments

- 13 segments, one per shot, numbered to match the shot list. Full text, word counts, and spoken times are in `docs/video-script.md`.
- Voice: Andi's cloned voice, generated per segment from the script. Record the narration first, then cut the picture to the voice, so the film is paced to real speech.
- Each segment is one WAV file. Check loudness per file with an RMS check before assembly. Regenerate any segment that is too quiet or clipped.

### Subtitle file

- File: `video-subtitles.srt`, in the same folder as the finished video sources. One cue per narration segment, timed to the spoken audio, not to the shot boundaries.
- Language: English only. Text identical to the narration, word for word, including numbers as spoken ("0.75", "100 percent", "25 of 25"). No Indonesian anywhere.
- Burn-in: ffmpeg `subtitles` filter at assembly time. Font: Inter, white text with a thin dark outline, bottom center, inside the safe area. Subtitles stay on screen for the full spoken line, never less than 1 second per cue.
- Verification, at the assembly step, not this step: transcribe the finished narration with faster-whisper and compare the transcript with the script word by word. Fix any subtitle mismatch before delivery.

### Title and close cards

- Built in the edit from the design tokens, not screen recorded. Paper #FBF7EF, ink #1C1917, terracotta #C2410C, Calistoga headlines, Inter body. Shot 2 title card, Shot 12 proof card, Shot 13 close card. No other built cards. No AI-generated image is used for any card.

## Editing timeline

Assemble in storyboard order. Cut on the narration: every sentence gets the shot it describes.

1. Lay the 13 narration WAVs in order on the voice track. This sets the spine of the edit. Total spoken time is about 120 seconds at 150 words per minute. The remaining 56 seconds of the 176-second runtime are picture holds, reading time, clicks, and the 2-second silence in Shot 11.
2. Lay the screen recordings under the narration in shot order: R6 first 6 seconds as Shot 1, title card as Shot 2, R7 as Shot 3, R1 as Shots 4 and 5, R2 as Shot 6, R3 as Shots 7 and 8, R4 as Shot 9, R5 as Shot 10, R6 full hold as Shot 11, proof card as Shot 12, close card as Shot 13.
3. Trim each recording to the shot duration in the table, keeping the 2-second handles only until the cut is locked, then trimming to the exact durations.
4. Transitions: hard cuts between Shots 1 to 11 and between Shots 12 to 13. One dissolve only, from Shot 11 to Shot 12, 0.5 seconds, marking the move from live product to the proof card. The title card in Shot 2 fades in from paper over 0.5 seconds. No other fades, wipes, or effects.
5. Overlays, in order: Shot 1 lower third "Already solved." Shot 3 lower third "For a support lead with 3 to 10 agents." Shot 5 lower third "5 matches. Top match: seed-01." Shot 7 lower third "The draft comes from the trace." Shot 10 baseline formula for the full shot. Shot 11 lower third "The loop closes." after the silence. All overlays in Inter, ink on paper, with a thin terracotta rule.
6. Subtitles: burn in from `video-subtitles.srt` with the ffmpeg `subtitles` filter, after the picture lock. Check every cue against the spoken line.
7. Sound: lay the narration bed first, then the interface click sounds named in the sound plan, then the silence beat. No music bed. Normalize the final mix to about -14 LUFS.
8. Export: 16:9, 1920 by 1080, 30 frames per second, H.264, file `video/demo.mp4`. Target runtime 2:56, hard limit under 5 minutes.
9. Verification, at the assembly step: watch the finished video once with the sound off, to check the picture alone tells the story, and once with the sound on, to check levels, sync, and narration audibility. Transcribe the narration with faster-whisper and compare with the script. Fix what either pass finds.

## Sound plan

- Music decision: no music bed. Basis: no music sourcing tool exists here, and no concrete licensed royalty-free source is named for this film, so no track is claimed or used. The narration is the bed, clearly above everything else. This follows the creative studio honest limit: music must be royalty-free with clear licensing, or the sound design stays minimal. Do not add a music bed later without naming a concrete licensed source and getting director approval.
- Narration: the voice bed throughout, one track, Andi's cloned voice, normalized to about -14 LUFS in the final mix. Every spoken line is ducked under nothing, because there is no music to duck under.
- Interface sounds, soft and optional, named per scene: Shot 4, one soft click on opening the ticket. Shot 5, one soft click on Search. Shot 7, one soft click on "Apply this fix". Shot 8, soft key taps while the line is edited, then one soft click on Send. Shot 9, one soft click on "Mark resolved and store". Shot 10, one soft click on the dashboard tab. Shot 11, one soft click on opening the second ticket. Each click is a single short interface sound, low in the mix, never louder than the narration. If a click sounds harsh in the mix, drop it. The film works with narration alone.
- Silence beat: one planned silence, 2 seconds inside Shot 11, after the line "It finds the memory we just stored." No narration, no click, no ambience. The picture holds on the match card. Short breaths also sit between segments where the picture needs reading time, but the Shot 11 silence is the only deliberate long beat.
- Final mix: narration clearly above every interface sound, no music bed, normalized to about -14 LUFS for online delivery.

## Numbers used, with sources

Every number in this storyboard comes from the QA report or the pitch. Nothing is invented.

- Seed-01 relevance about 0.75, next best 0.39, 5 matches. Exact live figures: seed-01 0.7365, next best 0.3255, live re-verification; seed-01 0.7470 in the `npm test` live happy path. Source: `docs/qa-report.md`.
- Dashboard: 0 to 1 resolved, reuse rate 100 percent, 7 minutes saved in the live end-to-end run; 6.8 minutes saved in the Playwright run, with 0.2 minutes handle time. Formula: 7-minute baseline minus handle minutes, per-ticket savings clamped at zero, computed from the session log. Source: `docs/qa-report.md`.
- Tests: `npm test` 25 of 25 pass, Playwright 22 of 22 pass (18 desktop at 1280 px, 3 mobile at 390 px, 1 console-error check), 0 console errors. Source: `docs/qa-report.md`.
- Conversation-write latency: 7.9 seconds in the Playwright QA run, about 25 to 35 seconds in earlier runs, about 30 seconds as the stated wait. Log polls every 5 seconds for up to 45 seconds. Source: `docs/qa-report.md`, F1.
- Demo data: 12 seeded resolutions, labelled "Demo data". Source: `docs/pitch.md`, `docs/qa-report.md`.
- Median handle time about 7 minutes, the baseline: DXA and CMP 2026 data, via doitify.com. Source: `docs/pitch.md`.

## What this storyboard does not cover

- No recording, rendering, or generation happens in this step. This file is the plan only.
- No YouTube upload step. The parent agent handles upload later on Andi's channel.
- No vertical cutdown is planned in this storyboard. If one is needed later, it is a separate edit with its own safe zones, not a crop of this film.
- The conversation log is not shown. If a later cut needs it, it needs a new shot and director approval.
- The exact edited line in Shot 8 is left to the recording session: one line, changed for this customer, visible on camera. The script does not invent the line text in advance, because it must be a real edit in the live draft.

## Approval

- Storyboard gate: **APPROVED by the director (coordinator) 29 Nov 2026, with one revision applied by the director:** Segment 5 narration dropped its opening line "I open the ticket." (the ticket is already opened in Shot 4) — now "The desk searches Meko shared memory." Totals updated: 300 words, 120.0 sec spoken, 56.0 sec picture time. No other changes. Production may start.
- Storyboard gate: director approval required before any production starts. Do not record, render, or generate until the director approves this file and `docs/video-script.md`.
