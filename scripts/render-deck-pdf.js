// Render the pitch deck PDF from docs/already-solved-pitch-deck.html.
// Same method as the original PDF (commit 7c8a0af, 29 Nov 2026): headless
// Chromium, page.pdf() with preferCSSPageSize + printBackground, so the
// @page size (13.333in x 7.5in) drives the output. 17 slides, one page
// per <section class="slide">. Usage: node scripts/render-deck-pdf.js
// Writes docs/already-solved-pitch-deck.pdf and prints the page count.
'use strict';

const fs = require('fs');
const path = require('path');

async function main() {
  const { chromium } = require('playwright');
  const htmlPath = path.join(__dirname, '..', 'docs', 'already-solved-pitch-deck.html');
  const outPath = path.join(__dirname, '..', 'docs', 'already-solved-pitch-deck.pdf');
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.goto('file://' + htmlPath, { waitUntil: 'load' });
    await page.waitForTimeout(500);
    const slides = await page.locator('section.slide').count();
    console.log('[deck-pdf] slides in HTML: ' + slides);
    await page.pdf({ path: outPath, preferCSSPageSize: true, printBackground: true });
    const bytes = fs.statSync(outPath).size;
    console.log('[deck-pdf] wrote ' + outPath + ' (' + (bytes / 1024).toFixed(0) + ' KB)');
  } finally {
    await browser.close();
  }
}

main().catch((err) => { console.error('[deck-pdf] FAILED: ' + err.message); process.exit(1); });
