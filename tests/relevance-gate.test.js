const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
const serverJs = require('node:fs').readFileSync(path.join(__dirname, '..', 'server', 'index.js'), 'utf8');
const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');

// Real tester evidence behind the gate: a useful match scored 0.66
// (10 Dec 2026), a wrong match scored 0.35 (21 Dec 2026), and the
// conflict relevance gate already uses 0.5.
test('match confidence threshold is 0.5', () => {
  assert.match(appJs, /MATCH_CONFIDENCE_THRESHOLD = 0\.5/);
});

test('weak-only matches say no match is strong enough and point to a fresh solve', () => {
  assert.match(appJs, /No verified fix is strong enough to apply/);
  assert.match(appJs, /Solve this ticket as a new issue/);
});

test('weak matches stay readable but are not presented as ready to apply', () => {
  assert.match(appJs, /is-weak/);
  assert.match(appJs, /Weak match/);
  assert.match(appJs, /Apply anyway/);
  assert.doesNotMatch(appJs, /score < 0\.2/);
});

test('dashboard explains raw Meko records versus stored resolutions', () => {
  assert.match(indexHtml, /id="metricStoredResolutions"/);
  assert.match(indexHtml, /id="memoryCountNote"/);
  assert.match(appJs, /regularMemories/);
  assert.match(appJs, /promotedRecords/);
});

test('weak override needs an explicit second step in the UI', () => {
  assert.match(appJs, /request-weak-override/);
  assert.match(appJs, /confirm-weak-override/);
  assert.match(appJs, /cancel-weak-override/);
  assert.match(appJs, /Override a weak match\?/);
  assert.match(appJs, /weakOverride: weakOverride === true/);
});

test('server refuses weak apply without explicit override and traces it', () => {
  assert.match(serverJs, /WEAK_MATCH_OVERRIDE_REQUIRED/);
  assert.match(serverJs, /body\.weakOverride !== true/);
  assert.match(serverJs, /weak-match-override/);
  assert.match(serverJs, /below the 0\.50 confidence gate/);
});

test('dashboard separates promoted records from promoted stored resolutions', () => {
  assert.match(indexHtml, /stored resolutions only/);
  assert.match(appJs, /hidden Meko record, not automatically a stored resolution/);
  assert.match(appJs, /autoNotes/);
});
