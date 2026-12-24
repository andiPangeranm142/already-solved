# Pitch: already-solved - Solve it once. Never solve it twice.

- Presenter: Andi Pangeran Maulana, solo, "Andi's Team"
- Event: ContextCon 2027, Final Demo Day, live online. A video never replaces this pitch.
- Spoken time: about 3 minutes (511 spoken words; about 3 min 24 sec at 150 words per minute). The text below is the full story plus speaker cues.
- Product: already-solved, a memory-first support desk. Repo: https://github.com/andiPangeranm142/already-solved
- Tagline: Solve it once. Never solve it twice.
- Timing plan (measured 29 Nov 2026 rehearsal, script word count at 150 words per minute): Problem about 27 sec, Who about 31 sec, Demo 100 sec on stage (about 62 sec spoken plus about 38 sec of clicks and pauses), Market about 32 sec, Why now about 12 sec, Ask about 41 sec. Stage total about 244 sec (about 4 min 04 sec). Spoken words alone are 511, about 3 min 24 sec; the demo section already contains 62 sec of that speech, so the stage total is speech plus the demo's non-speech time, not speech plus a separate 100 sec. The earlier plan understated Who (15 sec planned vs 31 sec spoken) and Ask (20 sec planned vs 41 sec spoken). Live-read numbers (Beat 2 scores, Beat 4 minutes saved) add about 2 sec each on top of the SAY count.

## How to use this file

- Lines marked SAY are spoken, word for word, in order. They total 511 words.
- Two beats are live-read, not memorised numbers: in Beat 2 the two relevance scores, and in Beat 4 the minutes saved, are read aloud from the screen at the CUE. Never quote those numbers from memory. A live run can differ from any rehearsal run. The spoken number itself is not counted in the SAY word total below; allow about 2 seconds for reading it.
- Lines marked CUE are not spoken. They tell the presenter where to click, where to pause, and what to point at.
- Lines marked NOTE are facts for questions after the pitch. Do not read them aloud unless a judge asks.
- Show the demo live first, then explain it.
- The demo data is 12 seeded past resolutions, labelled "Demo data" in the UI and in Meko. Say so on stage.

## 1. Problem

SAY: "Support teams solve the same issue twice. Then ten times. Then fifty times. Each time, the agent starts from zero: re-reads the ticket, re-diagnoses, re-invents the fix."

SAY: "The fix that worked last month lives in one agent's head. Or in a closed ticket nobody reopens. Or nowhere. Repeat contacts run 8.7 percent human-resolved and 11.3 percent AI-resolved within 7 days. Median handle time is about 7 minutes."

CUE: Pause after "or nowhere" for one beat. Do not add a story about a team we have not talked to. We have no customer interviews yet, and no real-team handle-time result yet. See "Not measured yet" at the end.

NOTE: Top-quartile teams reach 74 percent first-contact resolution, from MetricNet 2025. Repeat-contact figures are from Zendesk CX Trends 2026 data, and median handle time from DXA and CMP 2026 data, both via doitify.com. The benchmarks are cross-industry, not SaaS-only. Say "about" and name the source when a judge asks.

## 2. Who it is for

SAY: "already-solved is for a support lead at a small SaaS company, with 3 to 50 agents. Our beachhead is 3 to 10 agents."

SAY: "That lead measures first-contact resolution and handle time. They will switch only for a tool that stops repeat work, not for another chatbot that answers from docs."

SAY: "And for you, the judges: Use of Meko is 30 percent. Judge this on one question: does memory change the outcome? The next 90 seconds answer that."

CUE: Point at the screen, not at the judges, on the last line. Move straight to the queue. No slide break here.

NOTE: Judging weights are Use of Meko 30 percent, Impact and usefulness 25 percent, Technical execution 20 percent, Innovation 15 percent, Presentation 10 percent. Source: ContextCon 2027 rules on HackerEarth.

## 3. Demo - the center of the pitch

CUE: Before the pitch, open the hosted demo at https://already-solved.netlify.app. It already holds 12 labelled demo resolutions plus three genuine tester resolutions from one tester, 15 visible stored resolutions in total. Check the queue loads and read the dashboard baseline before speaking. Do not open a terminal on stage. Do not show a login screen, a loading spinner, or code. Local fallback is one command, `npm start`, with one required environment variable, `MEKO_API_KEY`.

CUE: Show the agent resolver in the sandbox: one strong verified match resolves into human approval, then one weak or injection ticket escalates without applying. Name the mode on screen. With no model configured, say deterministic fallback, not an LLM. Then show the benchmark panel: memory-first correct 23 of 24 labelled cases, baseline correct 12 of 24, one wrong fix held by approval. The demo below is only what the recorded QA proves works: the current suite is `npm test` 107 pass, 0 fail, 1 skip; the live end-to-end run passed against real Meko; Playwright mock QA passed 90 of 90 checks on desktop and 390 px mobile, with 0 app console errors outside injected error states. A live read-only pass rendered the hosted desk with GET requests only.

### Beat 1 - A repeat ticket arrives (queue screen, about 15 sec)

SAY: "Here is the queue. A new ticket just arrived: 'Checkout button does nothing on Safari', from Northwind Retail."

CUE: Click the new ticket to open it. Point at the title, the customer name, and the channel (email). The ticket is a repeat of seed-01, a past resolution stored in Meko as a demo memory.

CUE: The team solved this a month ago. The question, left hanging for the room, is whether the desk knows it too.

### Beat 2 - Memory search finds the past fix (ticket detail, about 25 sec)

SAY: "I open the ticket, and the desk searches Meko shared memory. It finds five stored fixes. The top match is the Safari checkout fix already stored by the team."

CUE: Click Search, or show the search results already on screen. Point at the relevance score next to the top stored fix and name that fix exactly as shown. The tester resolution can match this ticket, so do not assume seed-01 is first. Read it aloud, slowly, then read the next-best score. Read what is on screen. Do not quote a number from memory. Do not round the top score to "a perfect match". Read the score as it stands: a strong match.

SAY: "That gap is the point: this was not an answer from a help article, it was a resolution the team itself stored."

NOTE: Live-read rule, 29 Nov 2026: the two scores are read from the screen, never quoted from memory. A live run can differ from any rehearsal run, and an orphan memory once outranked seed-01 (see rehearsal.md §1). Recorded seed-01 scores were about 0.73 to 0.75, with next best about 0.32 to 0.35. On the hosted desk, name the top stored fix exactly as shown because the tester resolution can also match.

### Beat 3 - Read the trace, apply the fix, adapt the draft (ticket detail, about 25 sec)

SAY: "Here is the decision trace."

CUE: Scroll the trace spine, top to bottom. Point at the diagnosis step: Safari blocks third-party cookies by default, which breaks the payment iframe session. Then point at the fix step: set SameSite=None; Secure on the session cookie, plus a Safari fallback redirect.

SAY: "I click Apply this fix. The desk drafts the reply from the trace. I edit one line for this customer, then I send it."

CUE: Click "Apply this fix". Show the draft filled with the stored fix. Edit one visible line. Click Send. Show the edit: the agent adapts the fix, and the memory does not replace the agent.

CUE: If you open the conversation log, say this first: "Meko writes conversation turns in the background, so a turn can take about 30 seconds to show up here." In the Playwright QA run the turn appeared 7.9 seconds after opening the log. In earlier runs it took about 25 to 35 seconds. The log polls every 5 seconds for up to 45 seconds, and a Refresh button re-reads it. Do not wait on stage in silence. Move on to Beat 4 and come back to the log only if it has landed.

### Beat 4 - Resolve, store it back, watch the dashboard move (dashboard, about 25 sec)

SAY: "I mark it resolved and store it back into Meko, with its full trace. The next agent will find this fix too."

CUE: Click "Mark resolved and store". Then open the dashboard. Point at each number as you read it.

SAY: "The dashboard moves from the resolved count already on screen to one more. Read the reuse rate from the screen."

CUE: Point at minutes saved. Read the number on screen aloud, slowly. Read what is on screen. Do not quote 7 from memory. A fast run shows close to 7; a slower run shows less, and the published video shows the hosted dashboard at 6.8.

SAY: "That is the 7-minute baseline minus this run's handle time."

CUE: Say the baseline sentence in the same breath as the number you just read. In real use, the number comes from real handle times in the session log.

NOTE: Live-read rule, 29 Nov 2026: minutes saved is read from the dashboard, never quoted from memory, because it depends on this run's handle time. In the live end-to-end run the resolve took 0 minutes of handle time and showed 7 minutes saved. In the Playwright run it took 0.2 minutes and showed 6.8 minutes saved. The published video shows the hosted dashboard at 6.8 minutes saved. The formula is per spec and disclosed in the README: baseline 7 minutes, per-ticket savings clamped at zero, computed from the session log, never hardcoded.

SAY: "Now watch the loop close. I open a second identical ticket. It finds the memory we just stored."

CUE: Open the second identical ticket. Show that the new memory appears in the search results. This is the proof the store-back step worked. In recorded live runs, the second identical ticket found the new memory among five shown resolutions.

CUE: Pause here. The point is made without words: a repeat ticket starts from the fix that worked, the trace shows why, and the dashboard shows whether it keeps working. Then close the demo. Do not open the Memories list unless a judge asks. If asked, the list shows the 12 seeded resolutions, the tester resolution, and any new resolution stored during the demo. One promoted probe memory from adapter testing is hidden from that list by design and never appears in search results.

NOTE: Meko is the only store for memories. The backend is a thin Node server that speaks MCP directly over HTTPS with `fetch`, JSON-RPC, no MCP SDK. Meko MCP, 57 tools, verified by the live spike on 29 Nov 2026. The key stays server-side in an environment variable and is never committed.

## 4. Market

SAY: "The category is large. Global help desk software is estimated at 15.6 billion dollars in 2026, growing to 38.3 billion by 2036. That is Future Market Insights, November 2026."

SAY: "Estimate: 15 percent of that spend sits with small teams, a 2.34 billion dollar SAM, but bottom-up: 50,000 teams times 6 agents times 19 dollars a month times 12, or 68.4 million dollars a year. Our three-year target is 1,500 teams, 2.05 million dollars in ARR. That 15 percent is our assumption."

CUE: Do not present the SAM as the target. The SAM shows the category is large. The bottom-up figure sets the plan. The gap between them is expected: top-down counts all help desk spend, including enterprise suites and voice infrastructure, while bottom-up counts only small SaaS teams at our 19-dollar price.

NOTE: Year 1 is 100 teams, or 136,800 dollars in ARR (Estimate: 100 times 1,368 dollars per team per year). The beachhead is precise: small SaaS support teams of 3 to 10 agents, on email tickets, with the same 20 to 40 issues coming back every week, and no dedicated AI budget.

NOTE: First-100 plan: 20 teams from Demo Day and the HackerEarth page, 50 from direct outreach to 30 small SaaS teams in the YugabyteDB community and HackerEarth lists, and 30 from repo and video traffic after Demo Day. All 100 start on the Free tier. Target: 10 of the 100 on the Desk tier within 90 days, about 1,140 dollars per month at the 6-agent beachhead average (Estimate: 10 teams times 6 agents times 19 dollars).

### Rivals, in one line each

NOTE: Use these lines only if a judge asks about competition. Do not read all three on stage; the spoken pitch names no rival by name, to keep the 3-minute time.

- Zendesk owns the beachhead's helpdesk today, and its Copilot add-on costs 50 dollars per agent per month on top of a 55-dollar Suite Team seat. It answers from docs. It does not keep the decision trace.
- Intercom, now Fin, charges 0.99 dollars per Fin outcome on top of an 85-dollar Advanced seat. It resolves tickets. It does not show the agent's reasoning chain per ticket as an audit view.
- Sierra and Decagon prove the AI support category is funded. Sierra raised a 1.75 billion dollar Series F on 23 November 2026 at a 30 billion dollar valuation. Decagon is valued at 4.5 billion dollars after a 250 million dollar Series D in January 2026. Both start at about 50,000 dollars a year and up, which prices out a 5-agent team. That price gap is our opening.

NOTE: No rival in the 7-rival matrix publishes decision-trace memory or a show-your-work audit view as a product feature. That is the gap, and it is narrow: a feature gap, not a market gap. The competitor to watch is Zendesk, because it owns the ticket data and bought Forethought in March 2026, so it can add trace memory fastest.

## 5. Why now

SAY: "Meko is new, from 2026, and a Meko-native memory-first desk is still unbuilt. Incumbents answer from help-center articles. We store the resolved ticket, with its trace, and replay it."

CUE: Keep this section short. The demo already proved the timing.

NOTE: The head start is about 6 to 12 months before an incumbent ships the same idea as a feature. That is our estimate.

## 6. Ask

SAY: "We ask for two things. First, the Grand prize, 4,000 dollars, for the whole score: Impact at 25 percent and Technical execution at 20 percent."

SAY: "Second, the Best use of shared memory award, 1,000 dollars, for Use of Meko at 30 percent and Innovation at 15 percent. That is the award this product is built for."

SAY: "With more time, we build what we left out: email ingestion, live chat, voice, billing, and multi-workspace, each when a real team asks for it."

SAY: "Try it on your own support inbox. Free tier, one command, your own datapack. Solve it once. Never solve it twice."

CUE: Stop. Do not add a closing slide after the tagline. Take questions.

NOTE: Each roadmap item waits for its own trigger: email ingestion when a real team connects an inbox; live chat widget when the desk serves a public-facing site; voice channel when an enterprise pilot asks for it; billing and subscriptions at the first paying customer; multi-workspace support at the second team onboarded. None of them is needed to prove the idea or to score on any judging criterion.

NOTE: Total prizes are 10,000 dollars in cash: Grand 4,000, Runner-up 2,500, Second runner-up 1,500, Best use of shared memory 1,000, People's Choice 1,000. Submit deadline is 17 Jan 2027, 23:59 PT, which is 18 Jan 2027, 14:59 WIB. Judging is 18 to 24 Jan 2027. Winners are announced in Feb 2027; no official date is published yet.

## 7. Objection handling - short answers, for questions

- Why you and not Zendesk or Intercom? They answer from docs and ticket history. They do not keep the reasoning that solved the ticket, and they do not show it per ticket. We store the trace and replay it. Zendesk Copilot costs 50 dollars per agent per month extra; our Desk tier is 19 dollars per agent per month.
- What breaks first? Two honest limits, both disclosed in the README. First, Meko free-tier limits. Note these are one-time allowances for the life of the account, not monthly: 10 datapacks, 100 MB of knowledge base storage, 1,000 conversation turns, 10,000 memory adds, 1,000 memory searches, 1,000 knowledge base searches, 10 million Workbench tokens. Standard is 25 dollars per month, and its limits reset each calendar month: 50 datapacks, 5 GB storage, 10,000 conversation turns, 30,000 memory adds, 5,000 memory searches, 5,000 knowledge base searches, 50 million Workbench tokens. Second, conversation-write latency: Meko writes turns in the background, about 30 seconds, so the conversation log polls for up to 45 seconds and has a Refresh button.
- How does it scale? One datapack per team, so each team's memory is separate by design. The backend is a thin adapter: one module talks to Meko, so a Meko change is a config change, not a rewrite. There is no model dependency in the product, and Meko is open source under Apache 2.0, so self-hosted Meko is a fallback.
- How do you make money? Three tiers, anchored to sourced prices. Free is 0 dollars: 1 agent, 1 datapack, 100 stored memories. Desk is 19 dollars per agent per month, billed annually (23 dollars monthly): up to 10 agents, unlimited memories. Team is 45 dollars per agent per month, billed annually (54 dollars monthly): 11 to 50 agents, audit export and admin controls. No per-resolution fee: charging per resolution would tax the value memory creates.
- What if Zendesk copies the trace? It can, and that is the top threat. Our defense is to ship first, win the Meko-native story, and stay cheap enough that a Zendesk customer keeps us as a sidecar beside its helpdesk instead of waiting for the bundle.
- How does it learn? From recorded outcomes only. A fix that resolves a ticket earns proven reuse and a bounded rank gain. A fix set aside in a conflict loses rank. Promoted shared knowledge is read back into search and labelled. Relevance stays visible beside evidence rank.
- Is the demo real? Yes. The 12 seeded resolutions are labelled demo data, the search runs live against real Meko, the metrics are computed from the session log, and QA records `npm test` 107 pass, 0 fail, 1 skip, a live end-to-end pass, and Playwright mock QA 90 of 90. One real tester also resolved a genuine Safari checkout ticket from memory in under one minute, best match 0.66, with 6.8 minutes saved, in a second session solved a sync ticket fresh when the best match scored 0.35 and did not fit, and in a third session on 22 Dec 2026 solved a billing ticket fresh when the best match scored 0.34 and was marked weak. Matches below 0.50 relevance are marked weak, and applying one takes an explicit two-step override recorded on the trace. The live dashboard shows 3 resolved, 1 from memory, 2 fresh, 33% reuse, and 6.8 minutes saved. That is one tester across three sessions, not a team pilot, and one more unique tester is still needed.

## Not measured yet

- Measured handle-time fall on a real support team: no real team has used the product yet, so no measured fall exists. Fill with the first pilot team's before and after average handle time.
- First-contact resolution change on a real support team: not yet measured. Fill with the first pilot team's before and after first-contact resolution.
- Number of teams who try the Free tier after Demo Day: counted after Demo Day from signups. Fill with the signup count and its source.
- HackerEarth challenge page visitor count for ContextCon 2027: not published yet. Fill after Demo Day if HackerEarth publishes it.
- Share of help desk spend held by teams under 50 agents, from a sourced report: the 15 percent used for the SAM is our assumption. Fill with a sourced share if a report publishes one.
- Number of small SaaS companies with a 3 to 10 agent support team, by region, from a sourced count: the 50,000-team bottom-up figure is derived from a 604,880-company count of customer-experience technology users. Fill with a direct count if one is found.
- Meko plan limits are answered in README and in the objection answer above. They are not counted as unmeasured.
- Tickets per agent per month for a 3 to 10 agent SaaS team, from a sourced benchmark: the 100-tickets-per-agent estimate is derived from HDI workload data and adjusted down. Fill with a direct benchmark.
- Free-to-paid conversion rate for per-seat SaaS at the 19-dollar price point, from a sourced benchmark: the 10-of-100 target is our target, not a benchmark. Fill with a sourced rate.

## Sources used in this pitch

- Contest facts and judging weights: ContextCon 2027, YugabyteDB via HackerEarth, https://www.hackerearth.com/lp/challenges/contextcon
- Market size: Future Market Insights, via OpenPR, 19 Nov 2026, https://www.openpr.com/news/4694564/top-players-in-the-help-desk-software-market-fmi-forecasts-usd
- Support benchmarks: Zendesk CX Trends 2026 and DXA/CMP 2026, via https://doitify.com/planning/kpi-examples-customer-support/; MetricNet 2025, via https://www.employee-monitoring.net/blog/customer-support-team-monitoring
- Competitor prices read 29 Nov 2026 (Zendesk, Intercom, Freshdesk, Help Scout, Sierra, Decagon, Forethought).
- Sierra funding: 1.75 billion dollar Series F, 23 Nov 2026, at a 30 billion dollar valuation, via TechCrunch and sierra.ai.
- Meko free tier and Standard price: https://docs.mekodata.ai/use-meko/datapacks/; Meko open source: https://docs.mekodata.ai/llms-full.txt
- Demo proof: README records the live end-to-end evidence, Playwright mock QA 90 of 90, and the live read-only pass. The current suite is `npm test` 107 pass, 0 fail, 1 skip.

Current package note: the sandbox agent resolver searches memory, product knowledge, and past conversations first, applies only a verified fix at relevance 0.50 or higher with a safe margin, drafts the reply, and sends the resolution to human approval. Weak or ambiguous context escalates to a person. A configured OpenAI-compatible model can draft from cited context; without one, the deterministic fallback runs and is labelled as not an LLM. Instruction-like text in tickets or retrieved context is treated as data and stripped from drafting. Only approved fixes become searchable shared learning or move metrics. Four product runbooks ingest idempotently into Meko knowledge; passages are reading context and cannot be applied as verified fixes. The reproducible local benchmark compares memory-first with a no-memory baseline on 24 labelled cases: memory-first is correct on 23 of 24, resolves 13 to approval, and holds 1 wrong fix in approval; the baseline resolves 0 and is correct on 12 of 24 by escalating. Benchmark rows stay separate from hosted tester metrics. Current proof is npm test 107 pass, 1 skip, and Playwright mock QA 90/90. The public video at https://www.youtube.com/watch?v=YhAnc5_Qb_o runs 3 minutes 13 seconds and shows the agent resolver, human approval, labelled product knowledge, benchmark panel, sandbox, and decision packet artifacts. Direct Postgres is not claimed: Meko documents AMP Postgres databases in a datapack, memory and conversations are not exposed as user-facing tables, and no AMP database has been created for this desk.
