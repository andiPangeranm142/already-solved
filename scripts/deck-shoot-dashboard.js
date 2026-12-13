// Minimal dashboard re-shoot — already-solved, ContextCon step #4
// Opens one Safari ticket, applies the top stored fix, resolves it, and
// captures the dashboard viewport. The hosted dashboard already holds
// genuine tester evidence, so this script must never be used to recreate
// an empty baseline. It prints the live rate exactly as shown. The stored test memory
// is deleted afterwards by scripts/deck-cleanup.sh (marker in diagnosis).
// Usage: node scripts/deck-shoot-dashboard.js
// Saves docs/screenshots/raw/vp-dashboard.png (+ boxes.json dashboard entry).
// Exits 0 only when the reuse rate is 100%; exits 2 otherwise (retryable).
'use strict';

const fs = require('fs');
const path = require('path');
const net = require('net');
const dns = require('dns').promises;

if (process.env.ALLOW_LIVE_DECK_STAGE !== '1') { console.error('Refusing live deck capture. Set ALLOW_LIVE_DECK_STAGE=1 only after a state preflight that preserves tester evidence.'); process.exit(2); }
const BASE = 'https://already-solved.netlify.app';
const OUT = path.join(__dirname, '..', 'docs', 'screenshots', 'raw');
const MARKER = 'DECK-SHOT-' + Date.now();

function log(msg) { console.log('[deck-dash] ' + msg); }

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

async function startProxyForwarder() {
  const proxyUrl = process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || '';
  if (!proxyUrl) { log('No proxy env var set.'); return null; }
  const parsed = new URL(proxyUrl);
  const host = parsed.hostname;
  const port = Number(parsed.port || 3128);
  const addrs = await dns.lookup(host, { all: true });
  const target = addrs.find((a) => a.family === 6) || addrs[0];
  const server = net.createServer((clientSocket) => {
    const upstream = net.connect({ host: target.address, port });
    clientSocket.on('error', () => upstream.destroy());
    upstream.on('error', () => clientSocket.destroy());
    clientSocket.pipe(upstream);
    upstream.pipe(clientSocket);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(3129, '127.0.0.1', resolve); });
  log('Proxy forwarder up.');
  return server;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const forwarder = await startProxyForwarder();
  const { chromium } = require('playwright');
  const browser = await chromium.launch({
    proxy: forwarder ? { server: 'http://127.0.0.1:3129', bypass: 'localhost,127.0.0.1' } : undefined,
    args: ['--no-sandbox'],
  });
  let rate = '';
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, ignoreHTTPSErrors: true });
    const page = await context.newPage();
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#ticketList', { timeout: 30000 });
    await page.click('#newTicketBtn');
    await page.waitForSelector('#newTicketDialog:not([hidden])', { timeout: 10000 });
    await page.fill('#newTitle', 'Checkout button does nothing on Safari');
    await page.fill('#newCustomer', 'Northwind Retail');
    await page.selectOption('#newChannel', 'email');
    await page.fill('#newDescription', 'Customers on Safari click the checkout button and nothing happens. No error shown. Works fine in Chrome and Firefox.');
    await page.click('#createTicketBtn');
    // A cold instance's first Meko search can exceed 60 s (the app itself
    // anticipates this: "Memory search needs a retry — open the ticket and
    // press Search memory"). Wait longer, then retry via #searchBtn once.
    let cards = false;
    try {
      await page.waitForSelector('.match-card', { timeout: 120000 });
      cards = true;
    } catch {
      log('first search timed out; retrying via Search memory');
      await page.click('#searchBtn').catch((e) => log('searchBtn click failed: ' + e.message));
      await page.waitForSelector('.match-card', { timeout: 90000 });
      cards = true;
    }
    if (!cards) throw new Error('no match cards after search + retry');
    await page.locator('.match-card .btn-primary').first().click();
    await waitFor(async () => (await page.inputValue('#draftText') || '').includes('SameSite'), 15000, 'draft contains the stored fix');
    await page.waitForSelector('.match-card', { timeout: 60000 });
    await page.fill('#resolveDiagnosis', MARKER + ' Safari blocks third-party cookies by default, which breaks the payment iframe session.');
    const prefilled = await page.inputValue('#resolveFix');
    if (!prefilled || !prefilled.trim()) throw new Error('resolve fix prefill is empty');
    await page.fill('#resolveVerification', 'Opened the same checkout in Safari after the fix; the payment iframe session held.');
    await page.click('#resolveBtn');
    const deadline = Date.now() + 60000;
    for (;;) {
      const note = (await page.textContent('#resolveNote') || '').trim();
      if (note.includes('Resolution stored')) break;
      if (note) throw new Error('resolve failed: ' + note);
      if (Date.now() > deadline) throw new Error('timed out waiting for resolution stored note');
      await new Promise((r) => setTimeout(r, 500));
    }
    log('Safari resolution stored.');
    await page.click('[data-view="dashboard"]');
    await page.waitForSelector('#reuseRateValue', { timeout: 10000 });
    await waitFor(async () => (await page.textContent('#reuseRateValue') || '').includes('%'), 30000, 'reuse rate rendered');
    rate = (await page.textContent('#reuseRateValue')).trim();
    log('dashboard reuse rate: ' + rate +
      ', resolved=' + (await page.textContent('#metricTotalResolved')).trim() +
      ', minutes saved=' + (await page.textContent('#metricMinutesSaved')).trim() +
      ', memories=' + (await page.textContent('#metricMemories')).trim());
    await page.evaluate(() => window.scrollTo(0, 0));
    try { await page.waitForSelector('#toast[hidden]', { timeout: 8000 }); } catch { /* shoot anyway */ }
    const box = await page.locator('.dashboard').boundingBox();
    log('dashboard box: ' + (box ? Math.round(box.width) + 'x' + Math.round(box.height) + ' @ ' + Math.round(box.x) + ',' + Math.round(box.y) : 'n/a'));
    await page.screenshot({ path: path.join(OUT, 'vp-dashboard.png') });
    const boxesPath = path.join(__dirname, '..', 'docs', 'screenshots', 'boxes.json');
    let boxes = {};
    try { boxes = JSON.parse(fs.readFileSync(boxesPath, 'utf8')); } catch { /* first run */ }
    if (box) boxes.dashboard = { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) };
    fs.writeFileSync(boxesPath, JSON.stringify(boxes, null, 2) + '\n');
    log('saved vp-dashboard.png');
    await context.close();
  } finally {
    await browser.close().catch(() => {});
    if (forwarder) forwarder.close();
  }
  log('DONE — marker ' + MARKER + ' reuse=' + rate);
  process.exit(rate === '100%' ? 0 : 2);
}

main().catch((err) => { console.error('[deck-dash] FAILED: ' + err.message); process.exit(1); });
