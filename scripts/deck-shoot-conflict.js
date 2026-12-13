// Screenshot the staged conflict panel on the LIVE demo — already-solved
// Reads docs/screenshots/conflict-ids.json (written by
// scripts/deck-stage-conflict.sh) and opens the third ticket as Maya.
// Retries page reloads because the live demo runs on Netlify Functions
// with a shared Netlify Blobs ticket store. Retries remain only as a guard against transient network or cache timing.
// Each reload re-fetches the queue; once the third ticket's row is visible
// the detail usually follows on the same instance. Bounded retries; exits
// non-zero if the panel never renders. Does not resolve, dismiss, or
// promote anything — the panel stays open for the shot.
// Usage: node scripts/deck-shoot-conflict.js
// Screenshots land in docs/screenshots/raw/.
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
const GROUP_ID = IDS.groupId;

function log(msg) { console.log('[deck-shoot] ' + msg); }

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

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  log('third ticket: ' + THIRD_ID + ' group: ' + GROUP_ID);
  const forwarder = await startProxyForwarder();
  const { chromium } = require('playwright');
  const browser = await chromium.launch({
    proxy: forwarder ? { server: 'http://127.0.0.1:3129', bypass: 'localhost,127.0.0.1' } : undefined,
    args: ['--no-sandbox'],
  });
  try {
    let shot = false;
    for (let attempt = 1; attempt <= 8 && !shot; attempt++) {
      // Fresh context per attempt: the browser pins to one Netlify
      // instance per connection pool, so reloads in the same context hit
      // the same instance 8/8 times (6 Dec 2026). A new context re-rolls
      // the routing and can land on the staging instance.
      const attemptContext = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, ignoreHTTPSErrors: true });
      const page = await attemptContext.newPage();
      page.on('pageerror', (err) => { log('pageerror: ' + err.message); });
      try {
      log('attempt ' + attempt + ': loading queue as Maya');
      await page.goto(BASE, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#ticketList', { timeout: 30000 });
      await page.click('#agentSwitcher [data-agent-id="maya"]');
      await page.waitForSelector('#agentSwitcher [data-agent-id="maya"].is-active', { timeout: 10000 });
      await page.waitForTimeout(1500);
      const row = page.locator('[data-ticket-id="' + THIRD_ID + '"]');
      if ((await row.count()) === 0) {
        log('attempt ' + attempt + ': third ticket not in this queue fetch (other instance), retrying with a fresh context');
        continue;
      }
      log('attempt ' + attempt + ': third ticket row found, opening it');
      await row.first().click();
      await page.waitForSelector('#ticketDetail:not([hidden])', { timeout: 15000 });
      // The panel may need a re-search if this detail load hit the other
      // instance; poll the Search button a few times before retrying.
      for (let poll = 1; poll <= 4; poll++) {
        try {
          await page.waitForSelector('.conflict-panel', { timeout: 10000 });
        } catch {
          log('attempt ' + attempt + ' poll ' + poll + ': no panel yet, re-searching');
          await page.click('#searchBtn');
          continue;
        }
        const panelText = await page.textContent('.conflict-panel');
        if (!/Disable SAML SSO/.test(panelText) || !/ACS URL/.test(panelText)) {
          log('attempt ' + attempt + ': panel is not our group, retrying with a fresh context');
          break;
        }
        log('conflict panel visible: ' + panelText.slice(0, 160).replace(/\s+/g, ' '));
        await page.locator('.conflict-panel').scrollIntoViewIfNeeded();
        // Toasts hide 4s after they show; a shot taken under one gets a
        // black bar baked across the figure (seen 6 Dec 2026).
        try { await page.waitForSelector('#toast[hidden]', { timeout: 8000 }); } catch { /* shoot anyway */ }
        const panelBox = await page.locator('.conflict-panel').boundingBox();
        log('conflict panel box: ' + (panelBox ? Math.round(panelBox.width) + 'x' + Math.round(panelBox.height) + ' @ ' + Math.round(panelBox.x) + ',' + Math.round(panelBox.y) : 'n/a'));
        const crossCard = page.locator('.match-card:has(.cross-agent-badge)').first();
        let crossBox = null;
        if ((await crossCard.count()) > 0) {
          crossBox = await crossCard.boundingBox();
          log('cross-agent card box: ' + (crossBox ? Math.round(crossBox.width) + 'x' + Math.round(crossBox.height) : 'n/a'));
          await crossCard.screenshot({ path: path.join(OUT, 'match-crossagent.png') });
        } else {
          log('WARNING: no cross-agent badge card on this ticket view');
        }
        await page.screenshot({ path: path.join(OUT, 'vp-conflict.png') });
        await page.locator('.conflict-panel').screenshot({ path: path.join(OUT, 'conflict-panel.png') });
        const boxesPath = path.join(__dirname, '..', 'docs', 'screenshots', 'boxes.json');
        let boxes = {};
        try { boxes = JSON.parse(fs.readFileSync(boxesPath, 'utf8')); } catch { /* first run: no boxes file yet */ }
        if (panelBox) boxes.conflictPanel = { x: Math.round(panelBox.x), y: Math.round(panelBox.y), width: Math.round(panelBox.width), height: Math.round(panelBox.height) };
        if (crossBox) boxes.crossCard = { x: Math.round(crossBox.x), y: Math.round(crossBox.y), width: Math.round(crossBox.width), height: Math.round(crossBox.height) };
        fs.writeFileSync(boxesPath, JSON.stringify(boxes, null, 2) + '\n');
        log('saved vp-conflict.png + conflict-panel.png (+ match-crossagent.png); boxes updated');
        shot = true;
        break;
      }
      } finally {
        await attemptContext.close().catch(() => {});
      }
    }
    if (!shot) throw new Error('conflict panel did not render after 8 attempts');
  } finally {
    await browser.close().catch(() => {});
    if (forwarder) forwarder.close();
  }
  log('DONE');
}

main().catch((err) => { console.error('[deck-shoot] FAILED: ' + err.message); process.exit(1); });
