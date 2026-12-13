// Figure capture for the deck (Slide 4) — already-solved, ContextCon step #4
// Captures REAL screenshots of the LIVE demo as full viewports plus the
// bounding box of each figure region (boxes.json); a PIL composer crops the
// figures from the viewports. Viewport+clip is used instead of Playwright
// element screenshots: element shots of wide/tall regions came back
// shifted and clipped on this app (6 Dec 2026: rail, trace and dashboard
// element shots all lost their left/right edges), while the match-card
// element shots were clean, so match cards keep the element path.
//
// Flow (one browser session, Raka then Maya):
//   1. Safari ticket (Raka, Northwind Retail, email) -> queue viewport,
//      seed-01 match card, decision-trace viewport.
//   2. Apply seed-01 + resolve (retry with a fresh ticket if the resolve
//      lands on a Netlify instance that never saw the ticket — the live
//      demo's shared Netlify Blobs store) -> dashboard viewport.
//   3. Conflict panel: opens the third ticket staged by
//      scripts/deck-stage-conflict.sh (conflict-ids.json), with page-reload
//      retries until the ticket's queue fetch lands on the staging
//      instance. The panel stays open (no resolve/dismiss/promote).
// Nothing is promoted. The Safari resolution stored here is deleted by
// scripts/deck-cleanup.sh afterwards, along with the staged conflict
// memories; seeds and tester evidence must remain.
//
// Usage: node scripts/deck-shoot-figures.js
// Viewports land in docs/screenshots/raw/vp-*.png, boxes in
// docs/screenshots/boxes.json. Exits non-zero on failure.
'use strict';

const fs = require('fs');
const path = require('path');
const net = require('net');
const dns = require('dns').promises;

if (process.env.ALLOW_LIVE_DECK_STAGE !== '1') { console.error('Refusing live deck capture. Set ALLOW_LIVE_DECK_STAGE=1 only after a state preflight that preserves tester evidence.'); process.exit(2); }
const BASE = 'https://already-solved.netlify.app';
const OUT = path.join(__dirname, '..', 'docs', 'screenshots', 'raw');
const IDS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'screenshots', 'conflict-ids.json'), 'utf8'));
const THIRD_ID = IDS.thirdTicket.id;
const MARKER = 'DECK-SHOT-' + Date.now();

const ISSUE_TITLE = 'SSO login loops back to the sign-in page';
const boxes = {};

function log(msg) { console.log('[deck-figs] ' + msg); }

async function waitFor(fn, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  for (;;) {
    try {
      const out = await fn();
      if (out) return out;
    } catch (err) { lastErr = err; }
    if (Date.now() > deadline) throw new Error('timed out waiting for: ' + label + (lastErr ? ' (' + lastErr.message + ')' : ''));
    await new Promise((r) => setTimeout(r, 500));
  }
}

async function waitToastGone(page) {
  // Toasts hide 4s after they show; a shot taken under one gets a black
  // bar baked across the figure (seen 6 Dec 2026).
  try { await page.waitForSelector('#toast[hidden]', { timeout: 8000 }); } catch { /* already hidden or stuck; shoot anyway */ }
}

async function recordBox(page, locator, key) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('no bounding box for ' + key);
  boxes[key] = { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) };
  log(key + ' box: ' + boxes[key].width + 'x' + boxes[key].height + ' @ ' + boxes[key].x + ',' + boxes[key].y);
  return boxes[key];
}

async function startProxyForwarder() {
  const proxyUrl = process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || '';
  if (!proxyUrl) { log('No proxy env var set; Chromium will run without a proxy.'); return null; }
  const parsed = new URL(proxyUrl);
  const host = parsed.hostname;
  const port = Number(parsed.port || 3128);
  let target = null;
  try {
    const addrs = await dns.lookup(host, { all: true });
    target = addrs.find((a) => a.family === 6) || addrs[0];
  } catch (err) { log('Could not resolve proxy host ' + host + ': ' + err.message); return null; }
  const server = net.createServer((clientSocket) => {
    const upstream = net.connect({ host: target.address, port });
    clientSocket.on('error', () => upstream.destroy());
    upstream.on('error', () => clientSocket.destroy());
    clientSocket.pipe(upstream);
    upstream.pipe(clientSocket);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(3129, '127.0.0.1', resolve); });
  log('Proxy forwarder: 127.0.0.1:3129 -> [' + target.address + ']:' + port);
  return server;
}

async function createTicket(page, { title, customer, channel, description }) {
  await page.click('#newTicketBtn');
  await page.waitForSelector('#newTicketDialog:not([hidden])', { timeout: 10000 });
  await page.fill('#newTitle', title);
  await page.fill('#newCustomer', customer);
  await page.selectOption('#newChannel', channel);
  await page.fill('#newDescription', description);
  await page.click('#createTicketBtn');
  await page.waitForSelector('#ticketDetail:not([hidden])', { timeout: 15000 });
  const rows = await page.$$eval('.ticket-row', (els) => els.map((e) => e.getAttribute('data-ticket-id')));
  return rows[0] || null;
}

async function resolveOpenTicket(page, { diagnosis, fix, verification }) {
  // Wait for the auto-search to settle first: the detail re-renders when
  // matches arrive, wiping anything typed into the form (6 Dec 2026).
  await page.waitForSelector('.match-card', { timeout: 60000 });
  await page.fill('#resolveDiagnosis', diagnosis);
  // Always overwrite the fix when one is given: the resolve form is NOT
  // cleared when another ticket opens, so a leftover fix would be stored
  // again (6 Dec 2026: Maya's resolve silently stored Raka's fix A).
  if (fix && fix.trim()) {
    await page.fill('#resolveFix', fix);
  } else {
    const prefilled = await page.inputValue('#resolveFix');
    if (!prefilled || !prefilled.trim()) throw new Error('resolve fix is empty and no fix was given');
  }
  await page.fill('#resolveVerification', verification);
  await page.click('#resolveBtn');
  const deadline = Date.now() + 60000;
  for (;;) {
    const note = (await page.textContent('#resolveNote') || '').trim();
    if (note.includes('Resolution stored')) return note;
    if (note) throw new Error('resolve failed: ' + note);
    if (Date.now() > deadline) throw new Error('timed out waiting for: resolution stored note');
    await new Promise((r) => setTimeout(r, 500));
  }
}

async function ticketMemoryId(page, ticketId) {
  const data = await page.evaluate(async () => {
    const r = await fetch('/api/tickets');
    return r.json();
  });
  const t = (data.tickets || []).find((x) => x.id === ticketId);
  if (!t || !t.resolution || !t.resolution.memoryId) throw new Error('no stored memory for ticket ' + ticketId);
  return { memoryId: t.resolution.memoryId, conversationId: t.conversationId };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const forwarder = await startProxyForwarder();
  const { chromium } = require('playwright');
  const browser = await chromium.launch({
    proxy: forwarder ? { server: 'http://127.0.0.1:3129', bypass: 'localhost,127.0.0.1' } : undefined,
    args: ['--no-sandbox'],
  });
  const ids = { marker: MARKER, conflictGroup: IDS.groupId };
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, ignoreHTTPSErrors: true });
    const page = await context.newPage();
    page.on('pageerror', (err) => { log('pageerror: ' + err.message); });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#ticketList', { timeout: 30000 });
    log('live demo loaded; health: ' + await page.evaluate(async () => {
      const r = await fetch('/api/health');
      const j = await r.json();
      return j.status + '/' + j.meko + '/memories=' + j.memoryCount;
    }));

    // ---- Stage 1: Safari ticket (Raka) --------------------------------
    let safariId = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      safariId = await createTicket(page, {
        title: 'Checkout button does nothing on Safari',
        customer: 'Northwind Retail',
        channel: 'email',
        // NOTE: the run marker goes in the DIAGNOSIS, never the description.
        // A marker in the description leaks into the issue fingerprint and
        // the search query, which once boosted unrelated staged memories
        // into this ticket's results and surfaced a spurious conflict
        // (6 Dec 2026). The stored memory still carries the marker via the
        // diagnosis line, so cleanup-by-marker keeps working.
        description: 'Customers on Safari click the checkout button and nothing happens. No error shown. Works fine in Chrome and Firefox.',
      });
      log('Safari ticket attempt ' + attempt + ': ' + safariId);
      await page.waitForSelector('.match-card', { timeout: 60000 });
      // Queue viewport (rail + open ticket) at scroll top.
      await page.evaluate(() => window.scrollTo(0, 0));
      await waitToastGone(page);
      await recordBox(page, page.locator('.rail'), 'rail');
      // First match card box: the queue figure ends just below this card
      // so no card is ever cut mid-way (6 Dec 2026).
      await recordBox(page, page.locator('.match-card').first(), 'matchCard');
      await page.screenshot({ path: path.join(OUT, 'vp-queue.png') });
      log('saved vp-queue.png');
      // Seed-01 match card (element shot: clean for this element).
      await page.locator('.match-card').first().screenshot({ path: path.join(OUT, 'match-seed.png') });
      log('saved match-seed.png');
      // Decision trace via viewport + recorded box.
      await page.locator('.trace').scrollIntoViewIfNeeded();
      await waitToastGone(page);
      await recordBox(page, page.locator('.trace'), 'trace');
      await page.screenshot({ path: path.join(OUT, 'vp-trace.png') });
      log('saved vp-trace.png');
      // Apply + resolve; retry with a fresh ticket if this resolve lands
      // on an instance that never saw the ticket (NOT_FOUND).
      try {
        await page.locator('.match-card .btn-primary').first().click();
        await waitFor(async () => (await page.inputValue('#draftText') || '').includes('SameSite'), 15000, 'draft contains the stored fix');
        await resolveOpenTicket(page, {
          diagnosis: MARKER + ' Safari blocks third-party cookies by default, which breaks the payment iframe session.',
          fix: '',
          verification: 'Opened the same checkout in Safari after the fix; the payment iframe session held.',
        });
        break;
      } catch (err) {
        if (/No ticket with id/.test(err.message) && attempt < 3) {
          log('resolve hit another instance (' + err.message.slice(0, 80) + '); recreating the ticket');
          continue;
        }
        throw err;
      }
    }
    ids.safari = await ticketMemoryId(page, safariId);
    log('Safari resolution stored: ' + ids.safari.memoryId);

    // Dashboard viewport at scroll top.
    await page.click('[data-view="dashboard"]');
    await page.waitForSelector('#reuseRateValue', { timeout: 10000 });
    await waitFor(async () => (await page.textContent('#reuseRateValue') || '').includes('%'), 30000, 'reuse rate rendered');
    log('dashboard reuse rate: ' + (await page.textContent('#reuseRateValue')).trim() +
      ', resolved=' + (await page.textContent('#metricTotalResolved')).trim() +
      ', minutes saved=' + (await page.textContent('#metricMinutesSaved')).trim() +
      ', memories=' + (await page.textContent('#metricMemories')).trim());
    await page.evaluate(() => window.scrollTo(0, 0));
    await waitToastGone(page);
    await recordBox(page, page.locator('.dashboard'), 'dashboard');
    await page.screenshot({ path: path.join(OUT, 'vp-dashboard.png') });
    log('saved vp-dashboard.png');

    // ---- Stage 2: conflict panel (Maya, third ticket) -----------------
    // SKIP_CONFLICT=1 reuses the panel shots from an earlier run and stops
    // after stage 1 (the boxes file is still written, below).
    if (process.env.SKIP_CONFLICT !== '1') {
    let shot = false;
    for (let attempt = 1; attempt <= 8 && !shot; attempt++) {
      log('conflict attempt ' + attempt + ': loading queue as Maya');
      await page.goto(BASE, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#ticketList', { timeout: 30000 });
      await page.click('#agentSwitcher [data-agent-id="maya"]');
      await page.waitForSelector('#agentSwitcher [data-agent-id="maya"].is-active', { timeout: 10000 });
      await page.waitForTimeout(1500);
      const row = page.locator('[data-ticket-id="' + THIRD_ID + '"]');
      if ((await row.count()) === 0) {
        log('conflict attempt ' + attempt + ': third ticket not in this queue fetch (other instance), reloading');
        continue;
      }
      log('conflict attempt ' + attempt + ': third ticket row found, opening it');
      await row.first().click();
      await page.waitForSelector('#ticketDetail:not([hidden])', { timeout: 15000 });
      for (let poll = 1; poll <= 4; poll++) {
        try {
          await page.waitForSelector('.conflict-panel', { timeout: 10000 });
        } catch {
          log('conflict attempt ' + attempt + ' poll ' + poll + ': no panel yet, re-searching');
          await page.click('#searchBtn');
          continue;
        }
        const panelText = await page.textContent('.conflict-panel');
        if (!/Disable SAML SSO/.test(panelText) || !/ACS URL/.test(panelText)) {
          log('conflict attempt ' + attempt + ': panel is not our group, reloading');
          break;
        }
        log('conflict panel visible: ' + panelText.slice(0, 160).replace(/\s+/g, ' '));
        await page.locator('.conflict-panel').scrollIntoViewIfNeeded();
        await waitToastGone(page);
        await recordBox(page, page.locator('.conflict-panel'), 'conflictPanel');
        const crossCard = page.locator('.match-card:has(.cross-agent-badge)').first();
        if ((await crossCard.count()) > 0) {
          await recordBox(page, crossCard, 'crossCard');
          await crossCard.screenshot({ path: path.join(OUT, 'match-crossagent.png') });
          log('saved match-crossagent.png');
        } else {
          log('WARNING: no cross-agent badge card on this ticket view');
        }
        await page.screenshot({ path: path.join(OUT, 'vp-conflict.png') });
        log('saved vp-conflict.png');
        shot = true;
        break;
      }
    }
    if (!shot) throw new Error('conflict panel did not render after 8 attempts');
    } else {
      log('SKIP_CONFLICT=1: reusing conflict-panel shots from the earlier run');
    }

    // Merge with any boxes recorded by an earlier run (e.g. the conflict
    // panel box from deck-shoot-conflict.js) instead of overwriting them.
    const boxesPath = path.join(__dirname, '..', 'docs', 'screenshots', 'boxes.json');
    let existingBoxes = {};
    try { existingBoxes = JSON.parse(fs.readFileSync(boxesPath, 'utf8')); } catch { /* first run */ }
    fs.writeFileSync(boxesPath, JSON.stringify({ ...existingBoxes, ...boxes }, null, 2) + '\n');
    fs.writeFileSync(path.join(__dirname, '..', 'docs', 'screenshots', 'run-ids.json'), JSON.stringify(ids, null, 2) + '\n');
    log('boxes + run ids written');
    await context.close();
  } finally {
    await browser.close().catch(() => {});
    if (forwarder) forwarder.close();
  }
  log('DONE — marker ' + MARKER);
}

main().catch((err) => { console.error('[deck-figs] FAILED: ' + err.message); process.exit(1); });
