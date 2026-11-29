// Playwright end-to-end QA — already-solved
// Desktop (1280px) + mobile (390px) against the real server and live Meko.
// Checks: full UI flow (seed -> new ticket -> search -> apply -> send ->
// resolve -> dashboard moves), documentElement.scrollWidth == 390 at the
// 390px viewport, zero console errors, screenshots to qa/screenshots/.
// Cleans up the test resolution memory it creates; the seeded demo
// memories stay.
//
// VM networking quirk: the egress proxy is IPv6-only + MITM, and Chromium
// cannot use it directly. This script runs a localhost TCP forwarder on
// 127.0.0.1:3129 that pipes to the proxy's IPv6 address:3128 (resolved at
// runtime from https_proxy), and launches Chromium through it with
// ignoreHTTPSErrors. The app itself runs on localhost; the proxy only
// matters for Google Fonts, which must load or fall back gracefully.
//
// Usage: MEKO_API_KEY=<key> npm run qa
// Exits non-zero on any failure. Never prints the API key.
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const net = require('net');
const dns = require('dns').promises;
const { spawn } = require('child_process');

const PORT = 34513;
const BASE = 'http://127.0.0.1:' + PORT;
const SHOTS = path.join(__dirname, 'screenshots');
const MARKER = 'QA-E2E-' + Date.now();

const failures = [];
const consoleErrors = [];
function check(name, ok, detail) {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? ' — ' + detail : ''));
  if (!ok) failures.push(name + (detail ? ': ' + detail : ''));
}

async function waitFor(fn, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  for (;;) {
    try {
      const out = await fn();
      if (out) return out;
    } catch (err) { lastErr = err; }
    if (Date.now() > deadline) throw new Error('timed out waiting for: ' + label + (lastErr ? ' (' + lastErr.message + ')' : ''));
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function startProxyForwarder() {
  const proxyUrl = process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || '';
  if (!proxyUrl) {
    console.log('No proxy env var set; Chromium will run without a proxy.');
    return null;
  }
  const parsed = new URL(proxyUrl);
  const host = parsed.hostname;
  const port = Number(parsed.port || 3128);
  let target = null;
  try {
    const addrs = await dns.lookup(host, { all: true });
    target = addrs.find((a) => a.family === 6) || addrs[0];
  } catch (err) {
    console.log('Could not resolve proxy host ' + host + ': ' + err.message + '; running without a proxy.');
    return null;
  }
  const server = net.createServer((clientSocket) => {
    const upstream = net.connect({ host: target.address, port });
    clientSocket.on('error', () => upstream.destroy());
    upstream.on('error', () => clientSocket.destroy());
    clientSocket.pipe(upstream);
    upstream.pipe(clientSocket);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(3129, '127.0.0.1', resolve);
  });
  console.log('Proxy forwarder: 127.0.0.1:3129 -> [' + target.address + ']:' + port);
  return server;
}

function findSystemChrome() {
  const candidates = [
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
    '/opt/google/chrome/chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function main() {
  const apiKey = process.env.MEKO_API_KEY || '';
  if (!apiKey) {
    console.error('MEKO_API_KEY is not set. The QA flow runs against live Meko; set the key and run again.');
    process.exit(1);
  }
  fs.mkdirSync(SHOTS, { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-qa-'));

  // Start the app server.
  const serverProc = spawn('node', ['server/index.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, MEKO_API_KEY: apiKey, DATA_DIR: dataDir, PORT: String(PORT) },
    stdio: 'ignore',
  });
  const cleanup = async () => {
    try { serverProc.kill(); } catch { /* already dead */ }
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  };
  process.on('SIGINT', () => { cleanup().then(() => process.exit(130)); });

  let forwarder = null;
  let browser = null;
  let storedMemoryId = null;
  let testConversationId = null;
  try {
    forwarder = await startProxyForwarder();
    await waitFor(async () => {
      try { const r = await fetch(BASE + '/api/health'); return r.ok; } catch { return false; }
    }, 15000, 'server health');
    console.log('Server up at ' + BASE);

    const { chromium } = require('playwright');
    const launchOpts = {
      // Bypass the proxy for localhost: the app under test runs there,
      // and the egress proxy cannot reach it.
      proxy: forwarder ? { server: 'http://127.0.0.1:3129', bypass: 'localhost,127.0.0.1' } : undefined,
      args: ['--no-sandbox'],
    };
    try {
      browser = await chromium.launch(launchOpts);
    } catch (err) {
      const chrome = findSystemChrome();
      if (!chrome) throw err;
      console.log('Bundled Chromium launch failed (' + err.message.slice(0, 120) + '); falling back to system Chrome at ' + chrome);
      browser = await chromium.launch({ ...launchOpts, executablePath: chrome });
    }

    // ---- Desktop -------------------------------------------------------
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ignoreHTTPSErrors: true });
    const page = await context.newPage();
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push('desktop: ' + msg.text()); });
    page.on('pageerror', (err) => { consoleErrors.push('desktop pageerror: ' + err.message); });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#ticketList', { timeout: 15000 });
    check('desktop: page loads, queue visible', true);

    // Seed the demo data from the UI.
    await page.click('#seedBtn');
    await waitFor(async () => (await page.textContent('#seedStatus') || '').includes('stored'), 30000, 'seed status');
    const seedStatus = await page.textContent('#seedStatus');
    check('desktop: seed demo data from the UI', /stored/.test(seedStatus || ''), seedStatus);

    // New ticket matching the seeded Safari issue.
    await page.click('#newTicketBtn');
    await page.waitForSelector('#newTicketDialog:not([hidden])', { timeout: 5000 });
    await page.fill('#newTitle', 'Checkout button does nothing on Safari');
    await page.fill('#newCustomer', 'QA Customer');
    await page.selectOption('#newChannel', 'chat');
    await page.fill('#newDescription', MARKER + ' Customers on Safari click the checkout button and nothing happens. No error shown. Works fine in Chrome.');
    await page.click('#createTicketBtn');
    await page.waitForSelector('.match-card', { timeout: 30000 });
    const matchText = await page.textContent('#matchesList');
    check('desktop: memory search finds a past fix', /relevance/.test(matchText || ''), 'match list rendered');
    const seedBadge = await page.textContent('#matchesList');
    check('desktop: seeded match is labelled Demo data', /Demo data/.test(seedBadge || ''));

    // Apply the fix.
    await page.click('.match-card .btn-primary');
    await waitFor(async () => (await page.inputValue('#draftText') || '').includes('SameSite'), 10000, 'draft contains the stored fix');
    check('desktop: apply fills the draft with the stored fix', true);
    await page.screenshot({ path: path.join(SHOTS, 'desktop-ticket.png') });

    // Send the reply, then resolve.
    await page.click('#sendReplyBtn');
    await waitFor(async () => (await page.textContent('#draftNote') || '').includes('Reply sent'), 15000, 'reply sent note');
    check('desktop: reply sent and logged', true);
    const fixValue = await page.inputValue('#resolveFix');
    check('desktop: resolve form prefilled from the applied fix', fixValue.includes('SameSite'), fixValue.slice(0, 60));
    await page.click('#resolveBtn');
    await waitFor(async () => (await page.textContent('#resolveNote') || '').includes('Resolution stored'), 20000, 'resolution stored note');
    check('desktop: resolve stores the resolution in Meko', true);
    const stampVisible = await page.isVisible('#ticketStamp');
    check('desktop: "Solved from memory" stamp shows', stampVisible);

    // Dashboard moves.
    await page.click('[data-view="dashboard"]');
    await page.waitForSelector('#reuseRateValue', { timeout: 5000 });
    await waitFor(async () => (await page.textContent('#reuseRateValue') || '').includes('%'), 15000, 'reuse rate rendered');
    const reuseRate = await page.textContent('#reuseRateValue');
    const memoryResolved = await page.textContent('#metricMemoryResolved');
    check('desktop: dashboard reuse rate moves after a memory resolve', reuseRate.trim() !== '0%' && reuseRate.trim() !== '—', 'reuseRate=' + reuseRate.trim() + ' memoryResolved=' + memoryResolved.trim());
    await page.screenshot({ path: path.join(SHOTS, 'desktop-dashboard.png') });

    // Memories list shows the new resolution.
    await page.click('[data-view="memories"]');
    await page.waitForSelector('.memory-item', { timeout: 15000 });
    const memoriesText = await page.textContent('#memoriesList');
    check('desktop: memories list renders stored resolutions', /Checkout button/.test(memoriesText || ''));
    await page.screenshot({ path: path.join(SHOTS, 'desktop-memories.png') });

    // Capture the stored memory id for cleanup (from the API, not the key).
    const ticketsRes = await fetch(BASE + '/api/tickets');
    const tickets = (await ticketsRes.json()).tickets || [];
    const testTicket = tickets.find((t) => t.title.includes('Checkout button') && t.resolution && t.resolution.memoryId);
    storedMemoryId = testTicket ? testTicket.resolution.memoryId : null;
    testConversationId = testTicket ? testTicket.conversationId : null;
    check('desktop: test resolution memory id captured for cleanup', Boolean(storedMemoryId), storedMemoryId || 'none');
    await context.close();

    // ---- Mobile 390px ----------------------------------------------------
    const mContext = await browser.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: true });
    const mPage = await mContext.newPage();
    mPage.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push('mobile: ' + msg.text()); });
    mPage.on('pageerror', (err) => { consoleErrors.push('mobile pageerror: ' + err.message); });
    await mPage.goto(BASE, { waitUntil: 'domcontentloaded' });
    await mPage.waitForSelector('#ticketList', { timeout: 15000 });
    const scrollWidthQueue = await mPage.evaluate(() => document.documentElement.scrollWidth);
    check('mobile 390px: scrollWidth equals 390 on the queue', scrollWidthQueue === 390, 'scrollWidth=' + scrollWidthQueue);
    await mPage.screenshot({ path: path.join(SHOTS, 'mobile-queue.png') });
    // Open the test ticket on mobile and check again.
    await mPage.click('.ticket-row');
    await mPage.waitForSelector('#ticketDetail:not([hidden])', { timeout: 10000 });
    const scrollWidthTicket = await mPage.evaluate(() => document.documentElement.scrollWidth);
    check('mobile 390px: scrollWidth equals 390 on an open ticket', scrollWidthTicket === 390, 'scrollWidth=' + scrollWidthTicket);
    await mPage.screenshot({ path: path.join(SHOTS, 'mobile-ticket.png') });
    // Dashboard on mobile.
    await mPage.click('[data-view="dashboard"]');
    await mPage.waitForSelector('#reuseRateValue', { timeout: 5000 });
    const scrollWidthDash = await mPage.evaluate(() => document.documentElement.scrollWidth);
    check('mobile 390px: scrollWidth equals 390 on the dashboard', scrollWidthDash === 390, 'scrollWidth=' + scrollWidthDash);
    await mPage.screenshot({ path: path.join(SHOTS, 'mobile-dashboard.png') });
    await mContext.close();
  } finally {
    // Cleanup: delete the test-only resolution memory + conversation so
    // the datapack keeps only the 12 demo memories (plus real resolutions).
    // Meko also auto-extracts a short note from the sent reply turn; it
    // carries the run marker, so it is deleted too.
    if (storedMemoryId && testConversationId) {
      try {
        const { createMekoClient } = require('../server/lib/meko');
        const meko = createMekoClient({ apiKey, datapackId: process.env.MEKO_DATAPACK_ID || null });
        await meko.deleteMemory(storedMemoryId, testConversationId);
        const conv = await meko.createConversation('qa cleanup', { purpose: 'cleanup' });
        const listed = await meko.getAllMemoriesEnriched({ page: 1, pageSize: 100, promoted: false, conversationId: conv.id });
        for (const m of listed.memories) {
          if (m.text && m.text.includes(MARKER) && !(m.metadata && m.metadata.kind === 'resolution')) {
            await meko.deleteMemory(m.id, conv.id);
            console.log('cleanup: deleted auto-extracted note ' + m.id);
          }
        }
        await meko.deleteConversation(testConversationId);
        await meko.deleteConversation(conv.id);
        console.log('cleanup: deleted test memory ' + storedMemoryId + ' and its conversation');
      } catch (err) {
        console.log('cleanup WARNING: could not delete test memory ' + storedMemoryId + ': ' + err.message);
        failures.push('cleanup: test memory ' + storedMemoryId + ' was not deleted');
      }
    }
    if (browser) await browser.close().catch(() => {});
    if (forwarder) forwarder.close();
    await cleanup();
  }

  check('console errors across desktop + mobile', consoleErrors.length === 0, consoleErrors.length + ' error(s): ' + consoleErrors.slice(0, 3).join(' | '));
  console.log('\nScreenshots: ' + SHOTS);
  if (failures.length > 0) {
    console.log('\nQA FAILED (' + failures.length + '):');
    for (const f of failures) console.log('  - ' + f);
    process.exit(1);
  }
  console.log('\nQA: ALL CHECKS PASSED');
}

main().catch((err) => {
  console.error('QA script failed:', err.message);
  process.exit(1);
});
