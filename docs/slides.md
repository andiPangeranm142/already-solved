# Slide deck: already-solved - ContextCon 2027 Final Demo Day

- Product: already-solved, a memory-first support desk
- Tagline: Solve it once. Never solve it twice.
- Presenter: Andi Pangeran Maulana, solo, "Andi's Team"
- Event: ContextCon 2027 Final Demo Day, live online. A video never replaces this presentation.
- Repo: https://github.com/andiPangeranm142/already-solved
- Submit deadline: 17 Jan 2027, 23:59 PT, which is 18 Jan 2027, 14:59 WIB. Judging: 18 to 24 Jan 2027. Winners: Feb 2027, no official date published yet.
- Source for this deck: `docs/pitch.md`. One idea per slide, same order, same numbers, same wording where it matters. Demo numbers are read live from the screen in both: neither the pitch nor this deck scripts the Beat 2 scores or the Beat 4 minutes saved. Both list the observed range instead (live-read rule, 29 Nov 2026).
- Format: plain-text outline, not a rendered slide file. Each slide is specified precisely enough to build in any tool. Do not generate images for this deck.

## How to use this deck

- Each slide has a takeaway headline as its title, never a bare label. Content is at most 5 short lines. Live means less text on screen.
- Each slide has a visual description and speaker notes. Speaker notes are what Andi says, in plain spoken English, 2 to 4 sentences per slide, except Slide 5, which is the live demo cue card and has 2 short sentences per beat.
- Slide 5 is a cue card only. It is not shown as a slide while the demo runs. While the demo runs, the screen shows the live app, not the deck. Slides 1 to 4 run before the demo, Slides 6 to 12 run after it.
- Say the baseline caveat in the same breath as the minutes-saved number on Slide 5. Read the demo numbers from the screen. Beat 2 scores and Beat 4 minutes saved are never quoted from memory. Say that the demo data is labelled "Demo data" before the first demo beat.
- Every number in this deck comes from the source docs listed at the end, or from a linked source. Missing numbers are named plainly and listed in Appendix A4. Estimates are labelled "Estimate:" with the arithmetic shown.
- Language: all content in English. No Indonesian anywhere in this deck.

## Design direction for every slide

- Recall board identity matching the live desk: deep pine #07332B field, cream index cards #FBF7EF, ink text #1C1917, tangerine stamp accent #C2410C, lime recall signal for resolved states only. No dark navy, no card-grid wallpaper, no gradient, no mascot.
- Type: Calistoga for headlines and the wordmark, Inter for body and data. Headlines 36px or below on desktop, 28px on mobile. Body 14px to 16px.
- Layout: recall board. One idea per slide, one focal point, cream index cards on the pine field. Left-aligned text, thin line rules #E7DFD3, tangerine only for the accent, the match score, and the "Already solved" stamp.
- Logo mark: the wordmark in Calistoga plus the two-ticket mark two overlapping ticket shapes where the second is a lighter echo of the first, in terracotta on paper.
- Numbers use Inter with tabular numerals. Relevance scores, reuse rate, and minutes saved are plain numbers with a plain label, never a chart that hides the number.

## Timing plan

- Total spoken words: 522, about 3 min 29 sec at 150 words per minute, plus Q and A. Counted by script from the quoted speaker notes in this file, demo honesty notes and stage directions excluded. The pitch is 511 words, about 3 min 24 sec, so this deck is 11 words, about 4 sec, longer in spoken words.
- Per-slide spoken time, from word count at 150 words per minute, except Slide 5: Slide 1: about 8 sec. Slide 2: about 21 sec. Slide 3: about 9 sec. Slide 4: about 9 sec. Slide 5: about 100 sec on stage, live demo, 4 beats. Slide 6: about 20 sec. Slide 7: about 12 sec. Slide 8: about 9 sec. Slide 9: about 12 sec. Slide 10: about 12 sec. Slide 11: about 16 sec. Slide 12: about 8 sec.
- Stage time is longer than spoken time by the demo clicks and pauses: the demo beats carry 182 spoken words, about 73 sec of speech, inside a 100 sec stage section, so stage time before Q and A is about 3 min 59 sec. That is the same accounting as the pitch, whose 100 sec demo section also holds clicks and pauses beyond its spoken words.
- If time runs short, cut the spoken words on Slides 9 and 10 first, never cut a demo beat: the demo is the proof, and the slides after it record what it showed.

---

## Slide 1 - Title

**Headline: Solve it once. Never solve it twice.**

- Time: about 8 sec. Status: shown.
- Content:
  - already-solved
  - Solve it once. Never solve it twice.
  - Andi Pangeran Maulana, solo, Andi's Team
  - ContextCon 2027 Final Demo Day, live
  - https://github.com/andiPangeranm142/already-solved
- Visual: clean paper slide, #FBF7EF background. Large Calistoga wordmark "already-solved" in ink #1C1917, centred left. Tagline below it in Inter, ink soft #57534E. The two-ticket mark in terracotta #C2410C beside the wordmark, the second ticket a lighter echo of the first. Presenter name, team, and event in small Inter at the bottom. Repo URL in small Inter at the bottom. No other text, no image, no stat.
- Speaker notes: "Hello, I am Andi Pangeran Maulana, solo, from Andi's Team. This is already-solved. Solve it once. Never solve it twice."

## Slide 2 - Problem

**Headline: The same ticket comes back, and the team starts from zero every time.**

- Time: about 21 sec. Status: shown.
- Content:
  - Repeat tickets are re-read, re-diagnosed, and re-invented from zero.
  - The fix lives in one agent's head, in a closed ticket, or nowhere.
  - Repeat contacts within 7 days: 8.7% human-resolved, 11.3% AI-resolved.
  - Median handle time: about 7 minutes.
  - Sources: Zendesk CX Trends 2026 and DXA/CMP 2026, via doitify.com. Cross-industry, not SaaS-only.
- Visual: paper slide. A short repeat loop diagram in ink and terracotta, left to right, with a thin line and four small nodes: ticket, re-read, re-diagnose, re-invent, then an arrow back to ticket. The three numbers sit below the diagram in large Inter, with plain labels. No photo, no stock image, no extra text.
- Speaker notes: "Support teams solve the same issue twice, then ten times, then fifty times. Each time, the agent starts from zero. The fix lives in one head, in a closed ticket, or nowhere. Repeat contacts run 8.7 percent human-resolved and 11.3 percent AI-resolved within 7 days. Median handle time is about 7 minutes."

## Slide 3 - Solution

**Headline: Never solve it twice: every resolved ticket becomes shared memory.**

- Time: about 9 sec. Status: shown.
- Content:
  - Hosted resolutions become shared memory with a full decision trace. Sandbox resolutions stay in the visitor session and store a decision packet artifact in Meko.
  - A new ticket searches that memory first, and starts from the fix that worked.
  - The agent applies the fix, adapts it, and stores the new trace back.
  - Memory lives in Meko, shared across the team, not in one agent's head.
- Visual: paper slide. The loop from Slide 2, now closed: ticket, memory, fix, stored again, with a terracotta arrow back to the next ticket. The words "shared memory" and "full decision trace" are the only text on the diagram. One sentence on screen, no feature list, no screenshot.
- Speaker notes: "already-solved stores each resolved ticket in Meko shared memory, with its full decision trace. A matching ticket starts from the fix that worked."

## Slide 4 - Product

**Headline: The desk itself: queue, trace, and one hero number.**

- Time: about 9 sec. Status: shown before the demo. This slide shows the five screenshots. The live demo on Slide 5 shows them working.
- Content:
  - Queue: left-rail ledger, newest first, status, title, customer, age.
  - Ticket detail: memory match with relevance, plus the decision-trace spine.
  - Dashboard: one hero number, reuse rate, with minutes saved beside it.
  - Live demo, hosted: https://already-solved.netlify.app, two agents, one shared Meko memory.
- Visual: five screenshots captured from the live app on 6 Dec 2026, in the paper-ledger style, in reading order. Do not invent screenshots. The files are docs/screenshots/fig-queue.png, fig-conflict.png, fig-ticket.png, fig-dashboard.png, fig-trace.png. Re-check each one against the live app before Demo Day:
  - Figure 1, queue view: the left-rail ledger with ticket rows, newest first, the two-agent switcher (Raka working as billing/checkout/accounts, Maya as technical/sync/integrations), the open ticket "Checkout button does nothing on Safari", customer Northwind Retail, channel email, and the top-bar health dot "Memory connected".
  - Figure 2, conflict panel: the "Two stored fixes disagree" panel with the two stored fixes side by side (Maya: "Disable SAML SSO for now…", Raka: "The SAML assertion consumer URL…"), their relevance scores, a "Use this fix" button under each, and the "Not a conflict" dismiss button.
  - Figure 3, cross-agent match card: the memory match card showing a stored fix from the other agent ("Cross-agent reuse" badge), its relevance score, the stored fix text, and the "Apply this fix" button. This replaces the separate seed-01 card in the old spec; seed-01 itself is shown by its relevance in the trace figure.
  - Figure 4, dashboard view: the hero reuse rate as one large number, with the rows below it for tickets resolved from memory, tickets resolved in total, and minutes saved. (The crop ends below the minutes-saved row; the average-handle-time, memories-in-Meko, and promoted rows below it are in the live app, not in this crop.)
  - Figure 5, decision trace: the vertical decision-trace spine with its nodes in order, including the line "Memory search found 5 past fixes. Best match:..." with the relevance score.
- Speaker notes: "This is the desk: queue, ticket with its trace, and dashboard. The hero number is reuse rate. Now I show it live."

## Slide 5 - Demo (cue card only, not shown while the demo runs)

**Headline: Watch a repeat ticket solve itself from memory.**

- Time: about 100 sec, live demo, 4 beats. Status: cue card only. Do not project this slide during the demo. The screen shows the live app. Keep this slide in presenter view only.
- Content (cue card, for the presenter, not for the audience):
  - Beat 1, queue, about 15 sec: new ticket, "Checkout button does nothing on Safari", Northwind Retail, email.
  - Beat 2, search, about 25 sec: five shown resolutions, top stored Safari fix named exactly as shown. Read both scores from the screen (read the actual scores because the tester resolution can also match a Safari ticket; never quote them from memory).
  - Beat 3, trace and apply, about 25 sec: read the trace, click "Apply this fix", edit one line, send.
  - Beat 4, resolve and store, about 25 sec: mark resolved and store, dashboard moves from the count on screen to one more resolved ticket, read the reuse rate and minutes saved from the screen, then a second identical ticket finds the stored memory.
  - Before Beat 1, say the demo data is labelled "Demo data" in the UI and in Meko. Before the demo, open the hosted demo at https://already-solved.netlify.app; the hosted desk already holds 12 labelled demo resolutions plus three genuine tester resolutions from one tester, 15 visible stored resolutions in total. Check the queue loads. Do not open a terminal on stage. Do not show a login screen, a loading spinner, or code.
- Visual: none on the audience screen. The audience sees the live app only. In presenter view, this slide is a plain paper card with the 4 beats and the numbers to hit, in large Inter, so Andi can read it at a glance. No screenshot on this slide.
- Speaker notes (spoken during the live demo, 2 sentences per beat):
  - Beat 1: "Here is the queue. A new ticket just arrived: 'Checkout button does nothing on Safari', from Northwind Retail."
  - Beat 2: "I open the ticket, and the desk searches Meko shared memory. It finds 5 matches. The top match is seed-01, the Safari checkout fix. That gap is the point: this was not an answer from a help article, it was a resolution the team itself stored." Read both scores aloud from the screen between the two sentences: top score first, then the next best. Never quote them from memory.
  - Beat 3: "Here is the decision trace. Safari blocks third-party cookies by default, which breaks the payment iframe session, and the fix sets SameSite=None; Secure on the session cookie, plus a Safari fallback redirect. I click Apply this fix. The desk drafts the reply from the trace. I edit one line for this customer, then I send it."
  - Beat 4: "I mark it resolved and store it back into Meko, with its full trace. The next agent will find this fix too. The dashboard moves from the resolved count already on screen to one more. Read the reuse rate from the screen. That is the 7-minute baseline minus this run's handle time. Now watch the loop close. I open a second identical ticket. It finds the memory we just stored." Read the reuse rate and minutes saved aloud from the screen before the baseline sentence. Never quote 7 from memory.
  - Demo honesty notes, for the presenter only, not spoken unless asked: live-read rule, 29 Nov 2026: the Beat 2 scores and the Beat 4 minutes saved are read from the screen, never quoted from memory. Recorded seed-01 scores were about 0.73 to 0.75 with next best about 0.32 to 0.35. On the hosted desk the tester resolution may also match, so name the top stored fix exactly as shown and read both scores from the screen. Minutes saved depends on handle time: 7 in the live end-to-end run (0 min handle), 6.8 in the Playwright run (0.2 min), and the published video shows the hosted dashboard at 6.8 minutes saved. The formula is per spec and disclosed in the README: baseline 7 minutes, per-ticket savings clamped at zero, computed from the session log, never hardcoded. If the conversation log is opened, say first: "Meko writes conversation turns in the background, so a turn can take about 30 seconds to show up here." In the Playwright QA run the turn appeared 7.9 seconds after opening the log. In earlier runs it took about 25 to 35 seconds. The log polls every 5 seconds for up to 45 seconds, and a Refresh button re-reads it. Do not wait on stage in silence. Move on to Beat 4 and come back to the log only if it has landed. Do not open the Memories list unless a judge asks. If asked, the list shows the 12 seeded resolutions, the tester resolution, and any new resolution stored during the demo. One promoted probe memory from adapter testing is hidden from that list by design and never appears in search results.

## Slide 6 - Market

**Headline: A large category, a small beachhead, and a plan built on the small number.**

- Time: about 20 sec. Status: shown.
- Content:
  - TAM: $15.6B in 2026, growing to $38.3B by 2036. Source: Future Market Insights, Nov 2026.
  - SAM: $2.34B. Estimate: $15.6B x 15%. The 15% share is our assumption, not a sourced figure.
  - Bottom-up: $68.4M per year. Estimate: 50,000 teams x 6 agents x $19 per month x 12.
  - SOM, 3-year target: $2.05M ARR. Estimate: 1,500 teams x $1,368 per team per year.
  - Year 1: 100 teams, $136,800 ARR. Estimate: 100 x $1,368 per team per year.
- Visual: paper slide. Three bars that show the narrowing honestly, left to right: TAM $15.6B, SAM $2.34B, bottom-up $68.4M. The bars are terracotta, ink, and ink soft, with the value and the label under each bar. The assumption "SAM: 15% of help desk spend sits with small teams, our assumption" is printed on the slide under the SAM bar. A short line under the bars reads: "Top-down counts all help desk spend. Bottom-up counts only small SaaS teams at our $19 price. Trust the bottom-up figure for planning." No growth curve, no pie chart.
- Speaker notes: "Help desk software is estimated at 15.6 billion dollars in 2026, growing to 38.3 billion by 2036. Estimate: 15 percent sits with small teams, a 2.34 billion dollar SAM. Bottom-up is 68.4 million dollars a year. Target: 1,500 teams, 2.05 million dollars in ARR. That 15 percent is our assumption."

## Slide 7 - Traction

**Headline: Proven so far: the loop works live. Not yet proven: a real team.**

- Time: about 12 sec. Status: shown.
- Content:
  - Proven: `npm test` 107 pass, 1 skip, plus a recorded live happy path against real Meko.
  - Proven: Playwright mock QA 90/90 pass, desktop 1280px and mobile 390px, 0 app console errors outside injected error states.
  - Proven: live Meko happy path, seed-01 ~0.74, second ticket finds the stored memory.
  - Proven: 12 seeded demo resolutions, labelled "Demo data", repo public.
  - Proven: sandbox agent resolver searches first, applies only a verified fix at relevance 0.50 or higher with a safe margin, drafts, sends, and resolves into human approval. Weak or injection tickets escalate. No model is configured on the public server, so the deterministic fallback is labelled as not an LLM.
  - Proven: reproducible local benchmark on 24 labelled cases. Memory-first correct 23 of 24, resolves 13 to approval, holds 1 wrong fix in approval. No-memory baseline correct 12 of 24, resolves 0. Benchmark stays separate from hosted tester metrics.
  - Proven: measured learning loop. Proven reuse adds 0.03 to evidence rank, capped at 0.09; a conflict set-aside subtracts 0.04, capped at 0.08. Promoted shared knowledge is read back into search and labelled.
  - One real tester resolved a genuine Safari checkout ticket from memory in under one minute (best match 0.66, 6.8 minutes saved), then solved a sync ticket fresh in a second session when the best match scored 0.35, and a billing ticket fresh in a third session when the best match scored 0.34 and was marked weak. Matches below 0.50 relevance are marked weak, and applying one takes an explicit two-step override recorded on the trace. Live dashboard: 3 resolved, 33% reuse, 6.8 minutes saved. Not yet proven: no real-team pilot, so team handle-time and first-contact resolution changes are not measured yet.
- Visual: paper slide. A plain ledger list, two columns in words, not cards: left column headed "Proven" in good green #15803D, right column headed "Not yet proven" in ink soft #57534E. Each proven line carries a small terracotta tick. No fake customer logos, no fake growth chart, no testimonial. The unmeasured numbers are named in full, in ink, so the gap is visible.
- Speaker notes: "Proven: the agent resolves a strong verified match into approval and escalates weak or injection tickets. Benchmark memory-first is correct on 23 of 24 labelled cases against 12 of 24 for the no-memory baseline, with one wrong fix held by approval. Tests 107 pass with 1 skip, Playwright mock QA 90 of 90, zero app console errors outside injected error states, live against real Meko, and one real tester resolved from memory in under a minute, and second and third sessions from the same tester proved weak matches are flagged below 0.50 relevance and not applied. Not yet proven: no real team, so no measured team handle-time fall yet."

## Slide 8 - Business model

**Headline: Per seat, not per resolution, priced beside the incumbents.**

- Time: about 9 sec. Status: shown.
- Content:
  - Free, $0: 1 agent, 1 datapack, 100 stored memories, full trace viewer, dashboard.
  - Desk, $19 per agent per month, billed annually ($23 monthly): up to 10 agents, unlimited memories.
  - Team, $45 per agent per month, billed annually ($54 monthly): 11 to 50 agents, audit export, admin controls.
  - Anchors: Freshdesk $19, Help Scout $25 and $45, Zendesk $55 plus $50 Copilot, Intercom $85 plus $0.99 per outcome.
  - Why per seat: charging per resolution would tax the value memory creates.
- Visual: paper slide. Three tiers as three ledger columns on paper, left to right, Free, Desk, Team. Desk is marked with a thin terracotta rule and the word "Beachhead" above it. Prices are large Inter numbers. The anchor prices sit in one small line below the tiers. No pricing table wallpaper, no "most popular" badge, no discount claim.
- Speaker notes: "Free is zero dollars. Desk is 19 dollars per agent per month, Team is 45 dollars. We charge per seat, not per resolution."

## Slide 9 - Competition

**Headline: Every rival resolves tickets. No rival publishes decision-trace memory.**

- Time: about 12 sec. Status: shown. Speak this slide only in short form. The full one-line rival notes are in Appendix A5 for questions.
- Content:
  - Zendesk: owns the beachhead helpdesk today. Copilot is $50 per agent per month on top of a $55 Suite Team seat. It answers from docs, not from a stored trace.
  - Intercom, now Fin: $85 Advanced seat plus $0.99 per Fin outcome. It resolves tickets. It does not show the reasoning chain per ticket as an audit view.
  - Sierra and Decagon: funded, enterprise, from about $50,000 a year and up. That price gap is our opening.
  - Gap: no rival in the 7-rival matrix publishes decision-trace memory or a show-your-work audit view.
  - Top threat: Zendesk owns the ticket data, and bought Forethought in Mar 2026, so it can add trace memory fastest.
- Visual: paper slide. A small feature table, 4 rows, 3 columns: feature, already-solved, rivals. Rows: trace memory, Yes vs No or Unknown; show-your-work audit view, Yes vs No or Unknown; shared memory across agents, Yes vs Partial or Unknown; self-serve under $30 per seat, Yes vs No, except Freshdesk and Help Scout. Where a rival feature is unverified, the cell reads "Unknown", which beats a guess. The threat line sits below the table in ink soft.
- Speaker notes: "Zendesk and Intercom resolve tickets, and Sierra and Decagon prove the category is funded. No rival publishes decision-trace memory. Zendesk is the threat to watch, because it owns the ticket data."

## Slide 10 - Go-to-market

**Headline: The contest is the launch channel: 100 teams, then 10 paying.**

- Time: about 12 sec. Status: shown.
- Content:
  - First 100, by source: 20 from Demo Day and the HackerEarth page, 50 from direct outreach, 30 from repo and video traffic.
  - All 100 start on the Free tier.
  - Target: 10 of the 100 on the Desk tier within 90 days.
  - That is about $1,140 per month. Estimate: 10 teams x 6 agents x $19.
  - Outreach: 30 small SaaS teams in the YugabyteDB community and HackerEarth lists, one personal message each.
- Visual: paper slide. Three plain ledger rows, one per source, with the counts 20, 50, and 30 in large Inter, and a terracotta total line "100 teams" below them. A second short line below reads: "10 to Desk in 90 days, about $1,140 per month, Estimate". No funnel graphic, no map, no channel logos.
- Speaker notes: "The contest is our launch channel: 20 from Demo Day, 50 from outreach, 30 from repo and video. All 100 start free. Target: 10 on Desk in 90 days."

## Slide 11 - Ask

**Headline: Two awards, mapped to the criteria they answer.**

- Time: about 16 sec. Status: shown.
- Content:
  - Grand prize, $4,000: for Impact, 25%, and Technical execution, 20%.
  - Best use of shared memory, $1,000: for Use of Meko, 30%, and Innovation, 15%.
  - Total prizes in the contest are $10,000 in cash. Presentation is 10%.
  - Roadmap, by trigger: email ingestion when a real team connects an inbox; live chat when the desk serves a public-facing site; voice when an enterprise pilot asks for it; billing at the first paying customer; multi-workspace at the second team onboarded.
- Visual: paper slide. Two ledger rows, one per award, each with the amount in large Inter and the criteria it answers beside it, with the published weights. A thin line rule, then the roadmap triggers as one short ledger list, each item with its trigger in ink soft. No use-of-funds chart, no next-round slide, no raise amount. There is no raise in this deck.
- Speaker notes: "We ask for two things: the Grand prize, 4,000 dollars, for Impact and Technical execution, and the Best use of shared memory award, 1,000 dollars, for Use of Meko and Innovation. That is the award this product is built for."

## Slide 12 - Closing

**Headline: Try it on your own support inbox.**

- Time: about 8 sec. Status: shown, then stop. Take questions.
- Content:
  - Solve it once. Never solve it twice.
  - https://github.com/andiPangeranm142/already-solved
  - Try it on your own support inbox. Free tier, one command, your own datapack.
- Visual: clean paper slide, #FBF7EF background. Tagline in large Calistoga, ink, centred left. Repo URL below it in Inter, terracotta #C2410C. The two-ticket mark beside the tagline. Nothing new here: no stats, no contact form, no QR code.
- Speaker notes: "Try it on your own support inbox. Free tier, one command, your own datapack. Solve it once. Never solve it twice."

---

## Appendix

Appendix slides are not counted in the 12. Show them only if a judge asks. Do not read them aloud in the main talk.

### Appendix A1 - Architecture

- Headline: Meko is the memory layer. Everything else is a thin desk around it.
- Content:
  - Browser, static frontend: public/index.html plus styles.css plus app.js.
  - Node REST server: server/index.js, no framework.
  - Meko MCP: https://mcp.mekodata.ai/mcp, HTTPS JSON-RPC, SSE, memories, conversations, traces. Meko MCP, 57 tools.
  - Ticket store: Netlify Blobs in the hosted demo, local JSON files when run locally. Tickets and the session log live here. Metrics are computed from that log.
  - The frontend never sees the API key. The server holds it server-side in an environment variable.
- Visual: the same Mermaid diagram as the README, rendered on paper, left to right, with terracotta arrows:
  - ```mermaid
    flowchart LR
        Browser["Browser\nstatic frontend\npublic/index.html + styles.css + app.js"]
        Server["Node REST server\nserver/index.js\nno framework"]
        Meko["Meko MCP\nhttps://mcp.mekodata.ai/mcp\nHTTPS JSON-RPC, SSE\nmemories, conversations, traces"]
        Store["Ticket store\nNetlify Blobs when hosted\nlocal JSON files otherwise"]
        Browser --> Server
        Server --> Meko
        Server --> Store
    ```
- Speaker notes: "Meko holds the stored memories and conversations, and each resolution memory carries its trace text. The ticket spine lives with the ticket. The backend is a thin adapter that speaks MCP directly over HTTPS with fetch, no SDK, and without Meko there is no product."

### Appendix A2 - API table

- Headline: 19 routes, 18 paths, all in server/index.js.
- Content: the full API table, verified against server/index.js in the README:
  - GET /api/health: server plus Meko connection status and datapack.
  - GET /api/agents: the desk agents, Raka and Maya, with their roles.
  - GET /api/tickets: list tickets, newest first.
  - POST /api/tickets: open a ticket, creates a Meko conversation.
  - GET /api/tickets/:id: one ticket with its trace.
  - POST /api/tickets/:id/search: memory_search for past fixes, with relevance scores.
  - POST /api/tickets/:id/apply: memory_get_by_id plus draft the reply from the stored fix.
  - POST /api/tickets/:id/resolve-conflict: record which disagreeing fix stands and draft from it.
  - POST /api/tickets/:id/dismiss-conflict: record that a flagged group is not a conflict for this ticket.
  - POST /api/tickets/:id/draft: save an edited draft reply.
  - POST /api/tickets/:id/send-reply: conversation_add_message, logs the turn plus reasoning.
  - POST /api/tickets/:id/resolve: memory_add with the full trace, updates the session log.
  - POST /api/tickets/:id/promote: memory_promote to shared knowledge, operator-only.
  - GET /api/tickets/:id/conversation: conversation_get with messages.
  - GET /api/conversations: conversation_list, operator-only.
  - GET /api/memories: memory_get_all, regular plus promoted, resolutions only. ?refresh=1 bypasses the 10-min cache.
  - PATCH /api/memories/:id: memory_update, operator-only correction, recorded on the trace.
  - GET /api/metrics: reuse rate plus minutes saved, computed from the session log.
  - POST /api/seed-demo: idempotent seed of the 12 demo resolutions.
- Visual: a plain paper table, Inter, one row per route, method in terracotta, path in ink, action in ink soft. No diagram.
- Speaker notes: "Nineteen routes, eighteen paths. Every step of the loop is one route; memory and conversation routes map directly to Meko tools. The table is in the README, verified against the code."

### Appendix A3 - Honest limits

- Headline: What this desk does not do yet, stated plainly.
- Content (shortened from the README Honest limits list):
  - Hosted demo: the live app runs at https://already-solved.netlify.app, two agents sharing one Meko datapack. No auth, no multi-team support.
  - Meko free tier: 10 datapacks, 1,000 conversation turns, 10 million Workbench tokens, Standard $25 per month after that. Demo and judging traffic fit the free tier.
  - Search quality is Meko's: relevance comes from Meko hybrid search. A low score, under about 0.20, means read the fix before trusting it.
  - Promote is one-way and permanent: a promoted memory cannot be deleted. Only promote a memory you are sure about.
  - One promoted probe memory, PROBE4, is undeletable but hidden from the Memories list and never appears in search results.
  - Conversation turns arrive late: Meko writes turns in the background, about 30 seconds, 7.9 seconds in the QA run. The log polls every 5 seconds for up to 45 seconds, with a Refresh button.
  - Deleting a conversation is unreliable, Meko-side: conversation_delete returns deleted, but Meko keeps listing the conversation. Cleanup verifies memories only.
  - Memories-list cache is 10 minutes stale at most, unless Refresh is pressed.
  - Handle time starts at intake, against a 7-minute baseline, clamped at zero. Only tickets solved from memory count toward minutes saved.
  - Meko writes its own auto notes too: they carry no fix, so they stay out of the past-fix list, but they count in the dashboard total, labelled "Memories in Meko (including Meko's auto notes)".
  - Out of scope by design: no email ingestion, no live chat widget, no voice, no multi-channel, no SSO or roles beyond Meko datapack roles, no billing, no multiple workspaces, no model choice.
  - Seed data is invented and labelled "Demo data". Two genuine tester tickets and resolutions from one tester sit beside the seeds; that is one tester, not a pilot.
- Visual: a plain paper ledger list, one line per limit, ink soft, no red warning boxes, no hiding. The limits sit on the slide itself, in plain sight.
- Speaker notes: "These limits are in the README. The two that matter on stage are the late conversation turns and the one-way promote. Both are handled in the product, and both are disclosed."

### Appendix A4 - Not measured yet

- Headline: The 8 numbers we do not have yet, and what fills each one.
- Content: the 8 unmeasured numbers from the pitch, in full:
  - Measured handle-time fall on a real support team: no real team has used the product yet, so no measured fall exists. Fill with the first pilot team's before and after average handle time.
  - First-contact resolution change on a real support team: not yet measured. Fill with the first pilot team's before and after first-contact resolution.
  - Number of teams who try the Free tier after Demo Day: counted after Demo Day from signups. Fill with the signup count and its source.
  - HackerEarth challenge page visitor count for ContextCon 2027: not published yet. Fill after Demo Day if HackerEarth publishes it.
  - Share of help desk spend held by teams under 50 agents, from a sourced report: the 15 percent used for the SAM is our assumption. Fill with a sourced share if a report publishes one.
  - Number of small SaaS companies with a 3 to 10 agent support team, by region, from a sourced count: the 50,000-team bottom-up figure is derived from a 604,880-company count of customer-experience technology users. Fill with a direct count if one is found.
  - Tickets per agent per month for a 3 to 10 agent SaaS team, from a sourced benchmark: the 100-tickets-per-agent estimate is derived from HDI workload data and adjusted down. Fill with a direct benchmark.
  - Free-to-paid conversion rate for per-seat SaaS at the 19-dollar price point, from a sourced benchmark: the 10-of-100 target is our target, not a benchmark. Fill with a sourced rate.
- Visual: a plain paper list, one placeholder per row, in ink, with each gap named in full. No chart.
- Speaker notes: "These numbers are not in the deck because we do not have them yet. Each one says what fills it. The first two need a real pilot team."

### Appendix A5 - Q and A backup

- Headline: Six answers, ready if a judge asks. Do not read them on stage.
- Content: the 6 objection answers from the pitch, one per line:
  - Why you and not Zendesk or Intercom? They answer from docs and ticket history. They do not keep the reasoning that solved the ticket, and they do not show it per ticket. We store the trace and replay it. Zendesk Copilot costs $50 per agent per month extra; our Desk tier is $19 per agent per month.
  - What breaks first? Two honest limits, both disclosed in the README. First, Meko free-tier limits: 10 datapacks, 100 MB of knowledge base storage, 1,000 conversation turns, 10 million Workbench tokens, with Standard at $25 per month after that. Second, conversation-write latency: Meko writes turns in the background, about 30 seconds, so the conversation log polls for up to 45 seconds and has a Refresh button.
  - How does it scale? One datapack per team, so each team's memory is separate by design. The backend is a thin adapter: one module talks to Meko, so a Meko change is a config change, not a rewrite. There is no model dependency in the product, and Meko is open source under Apache 2.0, so self-hosted Meko is a fallback.
  - How do you make money? Three tiers, anchored to sourced prices. Free is $0: 1 agent, 1 datapack, 100 stored memories. Desk is $19 per agent per month, billed annually ($23 monthly): up to 10 agents, unlimited memories. Team is $45 per agent per month, billed annually ($54 monthly): 11 to 50 agents, audit export and admin controls. No per-resolution fee: charging per resolution would tax the value memory creates.
  - What if Zendesk copies the trace? It can, and that is the top threat. Our defense is to ship first, win the Meko-native story, and stay cheap enough that a Zendesk customer keeps us as a sidecar beside its helpdesk instead of waiting for the bundle.
  - Is the demo real? Yes. The 12 seeded resolutions are labelled demo data, the search runs live against real Meko, the metrics are computed from the session log, and QA records `npm test` 107 pass, 0 fail, 1 skip, a live end-to-end pass, and Playwright mock QA 90 of 90.
- Visual: a plain paper list, one objection per row, question in Calistoga, answer in Inter below it. No extra slides per question.
- Speaker notes: "Use these only if asked. Keep each answer short, name the number, and stop. Do not read all six on stage."

---

## Numbers used in this deck, with sources

- Repeat contacts within 7 days, 8.7% human-resolved, 11.3% AI-resolved: Zendesk CX Trends 2026, via doitify.com. Cross-industry, not SaaS-only. Source in pitch.md.
- Median handle time, about 7 minutes: DXA/CMP 2026, via doitify.com. Cross-industry. Source in pitch.md. This is also the 7-minute baseline in the minutes-saved formula.
- Top-quartile first-contact resolution, 74%: MetricNet 2025, via employee-monitoring.net. Named in pitch.md NOTE only, not on a slide. Do not present it as our result.
- Demo search (live-read on stage; read both scores from the screen, never quote them from memory): recorded seed-01 range about 0.73 to 0.75, next best about 0.32 to 0.35, five shown resolutions. The hosted tester resolution can also match a Safari ticket, so the presenter names the top stored fix exactly as shown. Source: README verified numbers.
- Demo dashboard (live-read on stage; read minutes saved from the screen, never quote 7 from memory): resolved count moves by one from the hosted tester baseline; read reuse rate from the screen; minutes saved was 7 in the live end-to-end run (0 min handle), 6.8 in the Playwright run (0.2 min), and the published video shows 6.8 on the hosted dashboard. Formula: max(0, 7 minus handle minutes) per memory-resolved ticket, computed from the session log. Source: docs/qa-report.md and README.md.
- Conversation turn latency: 7.9 seconds in the Playwright QA run, about 25 to 35 seconds in earlier runs, about 30 seconds as the stated wait. Log polls every 5 seconds for up to 45 seconds. Source: docs/qa-report.md, F1.
- Tests: `npm test` 107 pass, 0 fail, 1 skip. Playwright mock QA 90/90 pass at desktop 1280px and mobile 390px, scrollWidth 390, with 0 app console errors outside injected error-state responses. A live read-only Playwright pass rendered the hosted desk with GET requests only; host-injected Netlify HUD console noise is disclosed in README.
- Meko: MCP, 57 tools, verified live on 29 Nov 2026. Free tier: 10 datapacks, 100 MB knowledge base storage, 1,000 conversation turns, 10 million Workbench tokens, Standard $25 per month after that. Source: https://docs.mekodata.ai/use-meko/datapacks/
- Market: TAM $15.6B in 2026 to $38.3B by 2036, 9.4% CAGR: Future Market Insights, via OpenPR, 19 Nov 2026.
- SAM $2.34B: Estimate, $15.6B x 15%. The 15% share is our assumption, not a sourced figure. Source: pitch.md.
- Bottom-up $68.4M per year: Estimate, 50,000 teams x 6 agents x $19 per month x 12. The 50,000-team figure is derived from a 604,880-company count of customer-experience technology users, via axiobench.com, assuming about 8% are small SaaS companies with a 3 to 10 agent team.
- SOM $2.05M ARR: Estimate, 1,500 teams x $1,368 per team per year. Year 1: 100 teams, $136,800 ARR, Estimate, 100 x $1,368. Per-team year: 6 agents x $19 x 12 = $1,368. Source: pitch.md.
- First-100 plan and $1,140 per month: Estimate, 10 teams x 6 agents x $19. Sources: 20 Demo Day and HackerEarth, 50 outreach, 30 repo and video. Source: pitch.md.
- Pricing anchors, read 29 Nov 2026: Freshdesk Growth $19, Help Scout Standard $25, Help Scout Plus $45, Zendesk Suite Team $55, Zendesk Copilot $50 per agent per month add-on, Intercom Advanced $85, Intercom Fin $0.99 per outcome, Help Scout Envoy $0.75 per resolution, Freshdesk Pro $55.
- Competitor funding: Sierra $1.75B Series F on 23 Nov 2026 at a $30B valuation, via TechCrunch and sierra.ai. Decagon valued at $4.5B after a $250M Series D in Jan 2026. Both from about $50,000 a year and up. Source: pitch.md.
- Forethought: acquired by Zendesk, announced 11 Mar 2026, closed 26 Mar 2026.
- Intercom acquisition: Salesforce deal signed Jun 2026 for about $3.6B, closed Sep 2026.  Named in the market check only, not on a slide.
- Prizes and criteria: total $10,000 cash, Grand $4,000, Runner-up $2,500, Second runner-up $1,500, Best use of shared memory $1,000, People's Choice $1,000. Criteria: Use of Meko 30%, Impact and usefulness 25%, Technical execution 20%, Innovation 15%, Presentation 10%. Source: ContextCon 2027 rules via HackerEarth.

## Not measured yet (summary)

- The 8 unmeasured numbers in Appendix A4 are the full list. No other missing number is hidden in this deck. The two that matter most for Slide 7 are the real-team handle-time fall and the real-team first-contact resolution change.

## What this deck could not verify

- No real-team pilot exists, so no real-team handle-time or first-contact resolution result is in this deck. Two tester sessions from one tester are real and labelled as one tester. The other demo numbers are from seeded demo data and the QA runs.
- The 15% SAM share, the 50,000-team bottom-up count, the 100-tickets-per-agent estimate, and the 10-of-100 conversion target are estimates or targets, not sourced benchmarks. Each is labelled "Estimate:" with its arithmetic in this deck.
- The HackerEarth challenge page visitor count for ContextCon 2027 is not published yet. It is listed as unmeasured in Appendix A4.
- Meko plan limits are published and recorded in the pitch and README. They are not an unmeasured number.
- No trademark filing check was done for the name already-solved. The name check on 29 Nov 2026 covers GitHub, web search, product, company, and package collisions only, and is sufficient for a hackathon entry.
- The five screenshots on Slide 4 were captured from the live app on 6 Dec 2026 and are files in this deck (docs/screenshots/fig-queue.png, fig-conflict.png, fig-ticket.png, fig-dashboard.png, fig-trace.png). Re-check them against the live app before Demo Day.

Current package note: the sandbox agent resolver searches memory, product knowledge, and past conversations first, applies only a verified fix at relevance 0.50 or higher with a safe margin, drafts the reply, and sends the resolution to human approval. Weak or ambiguous context escalates to a person. A configured OpenAI-compatible model can draft from cited context; without one, the deterministic fallback runs and is labelled as not an LLM. Instruction-like text in tickets or retrieved context is treated as data and stripped from drafting. Only approved fixes become searchable shared learning or move metrics. Four product runbooks ingest idempotently into Meko knowledge; passages are reading context and cannot be applied as verified fixes. The reproducible local benchmark compares memory-first with a no-memory baseline on 24 labelled cases: memory-first is correct on 23 of 24, resolves 13 to approval, and holds 1 wrong fix in approval; the baseline resolves 0 and is correct on 12 of 24 by escalating. Benchmark rows stay separate from hosted tester metrics. Current proof is npm test 107 pass, 1 skip, and Playwright mock QA 90/90. The public video at https://www.youtube.com/watch?v=YhAnc5_Qb_o runs 3 minutes 13 seconds and shows the agent resolver, human approval, labelled product knowledge, benchmark panel, sandbox, and decision packet artifacts. Direct Postgres is not claimed: Meko documents AMP Postgres databases in a datapack, memory and conversations are not exposed as user-facing tables, and no AMP database has been created for this desk.
