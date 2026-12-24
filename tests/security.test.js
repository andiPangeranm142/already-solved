// Security fixes — already-solved
// Mock-Meko tests for the review fixes: per-IP rate limiting (M1),
// the seed-memory guard on PATCH (M2), the operator gate on promote
// (M3), server-side length caps (L1), Cache-Control: no-store on API
// JSON (L7), and the oversized-body abort (L2). No key, no network,
// no live Meko: the mock datapack holds one seed memory, one
// demo-only memory, and whatever the tests store.
'use strict';

const test = require('node:test');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { resetRateLimits } = require('../server/lib/rate-limit');

// --- Mock MCP server -------------------------------------------------------

function sseResult(id, textObj) {
  const payload = {
    jsonrpc: '2.0', id,
    result: { content: [{ type: 'text', text: typeof textObj === 'string' ? textObj : JSON.stringify(textObj) }] },
  };
  return 'event: message\ndata: ' + JSON.stringify(payload) + '\n\n';
}

function createMockMeko() {
  const memories = new Map();
  const artifacts = new Map();
  const conversations = new Map();
  let convSeq = 0;
  let memSeq = 0;
  // One seed memory (seedTicket + demo) and one demo-only memory
  // (demo, no seedTicket): both must refuse PATCH.
  memories.set('mem-seed-0001', {
    id: 'mem-seed-0001',
    text: 'RESOLVED: Checkout button does nothing on Safari\nCustomer: Northwind Retail | Channel: email\nSymptoms: Checkout button unresponsive on Safari 17.\nDiagnosis: Safari blocks third-party cookies.\nFix applied: Set SameSite=None; Secure on the session cookie.\nVerification: Checkout completes end to end on Safari 17.\nOutcome: Resolved.',
    metadata: { kind: 'resolution', demo: true, seedTicket: 'seed-01', customer: 'Northwind Retail', channel: 'email' },
    created_at: '2026-11-29T00:00:00Z',
    promoted: false,
  });
  memories.set('mem-demo-only', {
    id: 'mem-demo-only',
    text: 'RESOLVED: Demo-only memory\nCustomer: Demo Co | Channel: email\nSymptoms: Demo symptom.\nDiagnosis: Demo diagnosis.\nFix applied: Demo fix.\nVerification: Demo check.\nOutcome: Resolved.',
    metadata: { kind: 'resolution', demo: true, customer: 'Demo Co', channel: 'email' },
    created_at: '2026-11-29T00:00:00Z',
    promoted: false,
  });

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      let parsed = {};
      try { parsed = JSON.parse(body); } catch { /* ignore */ }
      const send = (obj) => { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); res.end(sseResult(parsed.id, obj)); };
      if (parsed.method === 'initialize') {
        return send({ protocolVersion: '2024-11-05', serverInfo: { name: 'mock-meko', version: '3.2.4' }, capabilities: {} });
      }
      if (parsed.method !== 'tools/call') { res.writeHead(400); res.end('unknown'); return; }
      const name = parsed.params.name;
      const args = parsed.params.arguments || {};
      if (name === 'conversation_create') {
        const id = 'conv-mock-' + (++convSeq);
        conversations.set(id, { id, title: args.title || '', messages: [] });
        return send({ id, agent_id: args.agent_id || null, title: args.title || null });
      }
      if (name === 'conversation_add_message') {
        const conv = conversations.get(args.conversation_id);
        if (conv) conv.messages.push({ input: args.input, output: args.output, reasoning: args.reasoning || '' });
        return send({ status: 'ok' });
      }
      if (name === 'conversation_get') {
        const conv = conversations.get(args.conversation_id) || { id: args.conversation_id, messages: [] };
        return send({ id: conv.id, title: conv.title || '', messages: args.include_messages ? conv.messages : undefined, message_count: conv.messages.length });
      }
      if (name === 'memory_add') {
        const id = 'mem-mock-' + (++memSeq);
        let metadata = {};
        try { metadata = JSON.parse(args.metadata || '{}'); } catch { /* ignore */ }
        memories.set(id, { id, text: args.text, metadata, created_at: new Date().toISOString(), promoted: false });
        return send({ id });
      }
      if (name === 'memory_search') {
        const results = [...memories.values()]
          .filter((m) => typeof m.searchScore === 'number')
          .sort((a, b) => b.searchScore - a.searchScore)
          .slice(0, args.limit || 5)
          .map((m) => ({ ...m, score: m.searchScore, raw_similarity_score: m.searchScore }));
        return send({ results });
      }
      if (name === 'conversation_list') return send({ conversations: [...conversations.values()] });
      if (name === 'memory_get_by_id') {
        const m = memories.get(args.memory_id);
        return send(m || { error: 'not_found' });
      }
      if (name === 'memory_get_all') {
        const rows = [...memories.values()].filter((m) => Boolean(m.promoted) === Boolean(args.promoted));
        if (args.promoted) return send({ promoted_memories: rows, total: rows.length, page: 1, total_pages: 1 });
        return send({ memories: rows, total: rows.length, page: 1, total_pages: 1 });
      }
      if (name === 'memory_update') {
        const m = memories.get(args.memory_id);
        if (m) m.text = args.text;
        return send({ status: 'updated', memory_id: args.memory_id });
      }
      if (name === 'artifact_put') {
        const bytes = Buffer.from(args.content_base64 || '', 'base64');
        const hash = crypto.createHash('sha256').update(bytes).digest('hex');
        artifacts.set(hash, { artifact_id: 'artifact-' + hash.slice(0, 12), content_hash: hash, filename: args.filename, content_type: args.content_type, size_bytes: bytes.length, stored_in: 'db', content_base64: args.content_base64 });
        const stored = artifacts.get(hash);
        return send({ artifact_id: stored.artifact_id, content_hash: hash, filename: stored.filename, content_type: stored.content_type, size_bytes: stored.size_bytes, stored_in: 'db' });
      }
      if (name === 'artifact_get') {
        const stored = artifacts.get(args.content_hash);
        if (!stored) return send({ error: 'ARTIFACT_NOT_FOUND' });
        return send(stored);
      }
      if (name === 'memory_promote') {
        for (const id of args.memory_ids || []) {
          const m = memories.get(id);
          if (m) m.promoted = true;
        }
        return send({ status: 'promoted' });
      }
      if (name === 'memory_delete_by_id') {
        memories.delete(args.memory_id);
        return send({ status: 'deleted' });
      }
      if (name === 'datapack_describe') {
        return send({ datapack_name: 'mock-datapack', datapack_id: 'mock-id', memory_count: memories.size });
      }
      if (name === 'track_token_usage') return send({ status: 'ok' });
      return send({ error: 'unknown_tool ' + name });
    });
  });
  return new Promise((resolve) => server.listen(0, () => resolve({ server, port: server.address().port, memories })));
}

// --- HTTP helpers ------------------------------------------------------------

async function raw(base, path, options) {
  const res = await fetch(base + path, { ...options, headers: { 'Content-Type': 'application/json', 'x-sandbox-session': 'test-sandbox-session-0001', ...((options && options.headers) || {}) } });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, body };
}

async function api(base, path, options) {
  const r = await raw(base, path, options);
  if (r.status < 200 || r.status >= 300) throw new Error('HTTP ' + r.status + ' ' + path + ': ' + JSON.stringify(r.body.error || r.body).slice(0, 300));
  return r.body;
}

async function startAppServer(t, mockPort, operatorToken) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-security-'));
  process.env.MEKO_API_KEY = 'test-key';
  process.env.MEKO_ENDPOINT = 'http://127.0.0.1:' + mockPort + '/mcp';
  process.env.DATA_DIR = dataDir;
  delete process.env.MEKO_DATAPACK_ID;
  if (operatorToken === undefined) delete process.env.OPERATOR_TOKEN;
  else process.env.OPERATOR_TOKEN = operatorToken;
  delete require.cache[require.resolve('../server/index.js')];
  const { server } = require('../server/index.js');
  await new Promise((resolve) => server.listen(0, resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  t.after(() => { server.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  return base;
}

async function createAndResolveTicket(base, title, promoteEvidence) {
  const created = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: title || 'Printer jams on every second page', description: 'The office printer jams whenever a job has more than one page.' }),
  });
  const ticket = created.ticket;
  const resolved = await api(base, '/api/tickets/' + ticket.id + '/resolve', {
    method: 'POST',
    body: JSON.stringify({ fix: 'Cleaned the pickup rollers and replaced the worn feed tire.' }),
  });
  const approved = await api(base, '/api/tickets/' + ticket.id + '/approval', { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
  if (!promoteEvidence) return approved.ticket;
  const evidence = await api(base, '/api/tickets/' + ticket.id + '/promote-evidence', {
    method: 'POST', body: '{}', headers: { 'x-operator-token': 'test-operator-token' },
  });
  return evidence.ticket;
}

let mock;
test.before(async () => { mock = await createMockMeko(); });
test.after(() => { mock.server.close(); });

// --- M3: promote gate, fail-closed ------------------------------------------

test('M3: promote is closed when no operator token is configured', async (t) => {
  const base = await startAppServer(t, mock.port, undefined);
  const ticket = await createAndResolveTicket(base);
  const noHeader = await raw(base, '/api/tickets/' + ticket.id + '/promote', { method: 'POST', body: '{}' });
  assert.equal(noHeader.status, 403);
  assert.equal(noHeader.body.error.code, 'OPERATOR_ONLY');
  // Even a guessed header must not open a tokenless server.
  const guessed = await raw(base, '/api/tickets/' + ticket.id + '/promote', {
    method: 'POST', body: '{}',
    headers: { 'Content-Type': 'application/json', 'x-operator-token': 'anything' },
  });
  assert.equal(guessed.status, 403);
  assert.equal(guessed.body.error.code, 'OPERATOR_ONLY');
  const after = await api(base, '/api/tickets/' + ticket.id);
  assert.equal(after.ticket.promoted, false);
});

test('M3: promote needs the right token, then works once', async (t) => {
  const base = await startAppServer(t, mock.port, 'test-operator-token');
  const ticket = await createAndResolveTicket(base, undefined, true);
  const noHeader = await raw(base, '/api/tickets/' + ticket.id + '/promote', { method: 'POST', body: '{}' });
  assert.equal(noHeader.status, 403);
  assert.equal(noHeader.body.error.code, 'OPERATOR_ONLY');
  const wrong = await raw(base, '/api/tickets/' + ticket.id + '/promote', {
    method: 'POST', body: '{}',
    headers: { 'Content-Type': 'application/json', 'x-operator-token': 'wrong-token' },
  });
  assert.equal(wrong.status, 403);
  const ok = await api(base, '/api/tickets/' + ticket.id + '/promote', {
    method: 'POST', body: '{}',
    headers: { 'Content-Type': 'application/json', 'x-operator-token': 'test-operator-token' },
  });
  assert.equal(ok.ticket.promoted, true);
  const again = await raw(base, '/api/tickets/' + ticket.id + '/promote', {
    method: 'POST', body: '{}',
    headers: { 'Content-Type': 'application/json', 'x-operator-token': 'test-operator-token' },
  });
  assert.equal(again.status, 400);
  assert.equal(again.body.error.code, 'ALREADY_PROMOTED');
});

// --- M2: seed guard -----------------------------------------------------------

test('M2: PATCH is operator-only, refuses seed and demo memories, allows stored ones', async (t) => {
  const base = await startAppServer(t, mock.port, 'test-operator-token');
  resetRateLimits();
  const operator = { 'Content-Type': 'application/json', 'x-operator-token': 'test-operator-token' };
  const seedBefore = mock.memories.get('mem-seed-0001').text;
  const anonymous = await raw(base, '/api/memories/mem-seed-0001', { method: 'PATCH', body: JSON.stringify({ text: 'RESOLVED: Rewritten seed\nFix applied: Nope.' }) });
  assert.equal(anonymous.status, 403);
  assert.equal(anonymous.body.error.code, 'OPERATOR_ONLY');
  assert.equal(mock.memories.get('mem-seed-0001').text, seedBefore, 'anonymous PATCH must not touch the memory');
  const seed = await raw(base, '/api/memories/mem-seed-0001', { method: 'PATCH', headers: operator, body: JSON.stringify({ text: 'RESOLVED: Rewritten seed\nFix applied: Nope.' }) });
  assert.equal(seed.status, 403);
  assert.equal(seed.body.error.code, 'SEED_MEMORY');
  assert.equal(mock.memories.get('mem-seed-0001').text, seedBefore, 'seed text must be untouched');
  const demoOnly = await raw(base, '/api/memories/mem-demo-only', { method: 'PATCH', headers: operator, body: JSON.stringify({ text: 'RESOLVED: Rewritten demo\nFix applied: Nope.' }) });
  assert.equal(demoOnly.status, 403);
  assert.equal(demoOnly.body.error.code, 'SEED_MEMORY');
  const ticket = await createAndResolveTicket(base, undefined, true);
  const memoryId = ticket.resolution.memoryId;
  const corrected = 'RESOLVED: Printer jams on every second page\nCustomer: Unknown customer | Channel: email\nSymptoms: The office printer jams whenever a job has more than one page.\nDiagnosis: Corrected diagnosis.\nFix applied: Cleaned the pickup rollers and replaced the worn feed tire.\nVerification: Printed a 10-page job twice with no jam.\nOutcome: Resolved.';
  const anonymousStored = await raw(base, '/api/memories/' + memoryId, { method: 'PATCH', body: JSON.stringify({ text: 'RESOLVED: Hijacked\nFix applied: Planted fix.' }) });
  assert.equal(anonymousStored.status, 403);
  assert.equal(anonymousStored.body.error.code, 'OPERATOR_ONLY');
  assert.notEqual(mock.memories.get(memoryId).text, 'RESOLVED: Hijacked\nFix applied: Planted fix.');
  const noFix = await raw(base, '/api/memories/' + memoryId, { method: 'PATCH', headers: operator, body: JSON.stringify({ text: 'RESOLVED: No fix line here.' }) });
  assert.equal(noFix.status, 400);
  assert.equal(noFix.body.error.code, 'NO_FIX');
  const ok = await api(base, '/api/memories/' + memoryId, { method: 'PATCH', headers: operator, body: JSON.stringify({ text: corrected }) });
  assert.equal(ok.memory.text, corrected);
  assert.equal(mock.memories.get(memoryId).text, corrected);
});

// --- L1: length caps -----------------------------------------------------------

test('L1: oversized fields are rejected with 400, at-limit values pass', async (t) => {
  const base = await startAppServer(t, mock.port, 'test-operator-token');
  resetRateLimits();
  const longTitle = await raw(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'x'.repeat(201), description: 'Short description.' }),
  });
  assert.equal(longTitle.status, 400);
  assert.equal(longTitle.body.error.code, 'TOO_LONG');
  const longDesc = await raw(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'Short title', description: 'x'.repeat(5001) }),
  });
  assert.equal(longDesc.status, 400);
  assert.equal(longDesc.body.error.code, 'TOO_LONG');
  const atLimit = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'x'.repeat(200), description: 'Short description.' }),
  });
  assert.equal(atLimit.ticket.title.length, 200);
  const longDraft = await raw(base, '/api/tickets/' + atLimit.ticket.id + '/draft', {
    method: 'POST',
    body: JSON.stringify({ text: 'x'.repeat(10001) }),
  });
  assert.equal(longDraft.status, 400);
  assert.equal(longDraft.body.error.code, 'TOO_LONG');
  const okDraft = await api(base, '/api/tickets/' + atLimit.ticket.id + '/draft', {
    method: 'POST',
    body: JSON.stringify({ text: 'x'.repeat(10000) }),
  });
  assert.equal(okDraft.ticket.draftReply.length, 10000);
  const longFix = await raw(base, '/api/tickets/' + atLimit.ticket.id + '/resolve', {
    method: 'POST',
    body: JSON.stringify({ fix: 'x'.repeat(5001) }),
  });
  assert.equal(longFix.status, 400);
  assert.equal(longFix.body.error.code, 'TOO_LONG');
  const longDiagnosis = await raw(base, '/api/tickets/' + atLimit.ticket.id + '/resolve', {
    method: 'POST',
    body: JSON.stringify({ fix: 'A short fix.', diagnosis: 'x'.repeat(5001) }),
  });
  assert.equal(longDiagnosis.status, 400);
  const longVerification = await raw(base, '/api/tickets/' + atLimit.ticket.id + '/resolve', {
    method: 'POST',
    body: JSON.stringify({ fix: 'A short fix.', verification: 'x'.repeat(5001) }),
  });
  assert.equal(longVerification.status, 400);
});

// --- M1: rate limiting ----------------------------------------------------------

test('M1: 30 POSTs/min/IP, the 31st answers 429 with Retry-After', async (t) => {
  const base = await startAppServer(t, mock.port, 'test-operator-token');
  resetRateLimits();
  for (let i = 0; i < 30; i++) {
    const r = await raw(base, '/api/tickets', { method: 'POST', body: JSON.stringify({}) });
    assert.equal(r.status, 400, 'first 30 POSTs must pass the limiter (400 is validation, not rate limiting)');
  }
  const limited = await raw(base, '/api/tickets', { method: 'POST', body: JSON.stringify({}) });
  assert.equal(limited.status, 429);
  assert.equal(limited.body.error.code, 'RATE_LIMITED');
  const retryAfter = Number(limited.headers.get('retry-after'));
  assert.ok(Number.isInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 60, 'Retry-After must be 1-60, got ' + limited.headers.get('retry-after'));
  assert.equal(limited.headers.get('cache-control'), 'no-store');
  // Plain GETs stay unthrottled even after the POST budget is spent.
  const health = await raw(base, '/api/health');
  assert.equal(health.status, 200);
  const tickets = await raw(base, '/api/tickets');
  assert.equal(tickets.status, 200);
});

test('M1: expensive endpoints have their own 10/min budget', async (t) => {
  const base = await startAppServer(t, mock.port, 'test-operator-token');
  resetRateLimits();
  for (let i = 0; i < 10; i++) {
    const r = await raw(base, '/api/memories?refresh=1');
    assert.equal(r.status, 200, 'first 10 refreshes must pass, got ' + r.status);
  }
  const limitedRefresh = await raw(base, '/api/memories?refresh=1');
  assert.equal(limitedRefresh.status, 429);
  assert.equal(limitedRefresh.body.error.code, 'RATE_LIMITED');
  // A cached memories read is not a refresh and stays unthrottled.
  const cached = await raw(base, '/api/memories');
  assert.equal(cached.status, 200);
  resetRateLimits();
  for (let i = 0; i < 10; i++) {
    const r = await raw(base, '/api/seed-demo', { method: 'POST', body: '{}', headers: { 'x-operator-token': 'test-operator-token' } });
    assert.equal(r.status, 200, 'first 10 seed calls must pass, got ' + r.status);
  }
  const limitedSeed = await raw(base, '/api/seed-demo', { method: 'POST', body: '{}', headers: { 'x-operator-token': 'test-operator-token' } });
  assert.equal(limitedSeed.status, 429);
  assert.equal(limitedSeed.body.error.code, 'RATE_LIMITED');
});

// --- L7 + L2 ---------------------------------------------------------------------

test('L7: API JSON answers Cache-Control: no-store', async (t) => {
  const base = await startAppServer(t, mock.port, 'test-operator-token');
  const health = await raw(base, '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('cache-control'), 'no-store');
});

test('L2: an oversized body answers 413', async (t) => {
  const base = await startAppServer(t, mock.port, 'test-operator-token');
  resetRateLimits();
  let r;
  try {
    r = await raw(base, '/api/tickets', {
      method: 'POST',
      body: JSON.stringify({ title: 'x'.repeat(1024 * 1024 + 10), description: 'Too big.' }),
    });
  } catch (err) {
    assert.fail('oversized POST must answer 413, the connection failed instead: ' + err.message);
  }
  assert.equal(r.status, 413);
  assert.equal(r.body.error.code, 'TOO_LARGE');
});

// --- Static checks: headers config + no Promote button ----------------------------

test('L3: netlify.toml carries the security headers, API gets no-store', () => {
  const toml = fs.readFileSync(path.join(__dirname, '..', 'netlify.toml'), 'utf8');
  assert.match(toml, /Content-Security-Policy/);
  assert.match(toml, /default-src 'self'/);
  // Fonts are self-hosted: no outside origin may appear in the CSP.
  assert.match(toml, /font-src 'self'/);
  assert.match(toml, /style-src 'self'/);
  assert.ok(!toml.includes('fonts.googleapis.com') && !toml.includes('fonts.gstatic.com'), 'CSP must not allow Google Fonts origins');
  assert.match(toml, /img-src 'self' data:/);
  assert.match(toml, /frame-ancestors 'none'/);
  assert.match(toml, /X-Content-Type-Options/);
  assert.match(toml, /Referrer-Policy/);
  assert.match(toml, /for = "\/api\/\*"/);
  assert.match(toml, /Cache-Control = "no-store"/);
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.ok(!html.includes('fonts.googleapis.com') && !html.includes('fonts.gstatic.com'), 'the demo must not load Google Fonts');
});

test('M3: the public demo has no Promote button and no inline style attribute', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  assert.ok(!html.includes('promoteBtn'), 'index.html must not contain the Promote button');
  assert.ok(!js.includes('promoteBtn'), 'app.js must not reference the Promote button');
  assert.ok(!js.includes('promoteTicket'), 'app.js must not contain the promote handler');
  assert.ok(!js.includes('style="--spine-i'), 'trace stagger must not use an inline style attribute');
});


test('operator gate covers the conversation list, and body types are validated', async (t) => {
  const base = await startAppServer(t, mock.port, 'test-operator-token');
  resetRateLimits();
  const anonymous = await raw(base, '/api/conversations');
  assert.equal(anonymous.status, 403);
  assert.equal(anonymous.body.error.code, 'OPERATOR_ONLY');
  const operator = await raw(base, '/api/conversations', {
    headers: { 'Content-Type': 'application/json', 'x-operator-token': 'test-operator-token' },
  });
  assert.equal(operator.status, 200);
  assert.ok(Array.isArray(operator.body.conversations));

  const nullBody = await raw(base, '/api/tickets', { method: 'POST', body: 'null' });
  assert.equal(nullBody.status, 400);
  assert.equal(nullBody.body.error.code, 'BAD_BODY');
  const badCustomer = await raw(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'A title', description: 'A description.', customer: 42 }),
  });
  assert.equal(badCustomer.status, 400);
  assert.equal(badCustomer.body.error.code, 'BAD_FIELD');
  const created = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'Validation ticket', description: 'Checks optional field types.' }),
  });
  const badOutcome = await raw(base, '/api/tickets/' + created.ticket.id + '/resolve', {
    method: 'POST',
    body: JSON.stringify({ fix: 'A fix.', outcome: 42 }),
  });
  assert.equal(badOutcome.status, 400);
  assert.equal(badOutcome.body.error.code, 'BAD_FIELD');
});

test('search looks past auto-notes, and apply only accepts a shown match', async (t) => {
  const base = await startAppServer(t, mock.port, 'test-operator-token');
  resetRateLimits();
  for (let i = 0; i < 6; i++) {
    mock.memories.set('mem-auto-note-' + i, {
      id: 'mem-auto-note-' + i,
      text: 'Auto summary of a conversation turn.',
      metadata: { source: 'auto-extract' },
      searchScore: 0.99 - i * 0.01,
      created_at: '2026-12-13T00:00:00Z',
      promoted: false,
    });
  }
  mock.memories.set('mem-real-fix', {
    id: 'mem-real-fix',
    text: 'RESOLVED: Checkout button does nothing\nCustomer: Example Co | Channel: web\nSymptoms: Checkout click does nothing.\nDiagnosis: Cookie blocked.\nFix applied: Set the session cookie for cross-site use.\nVerification: Checkout completes.\nOutcome: Resolved.',
    metadata: { kind: 'resolution', customer: 'Example Co', channel: 'web' },
    searchScore: 0.9,
    created_at: '2026-12-13T00:00:00Z',
    promoted: false,
  });
  const created = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'Checkout button does nothing', description: 'The checkout click does nothing on Safari.' }),
  });
  const searched = await api(base, '/api/tickets/' + created.ticket.id + '/search', { method: 'POST', body: '{}' });
  assert.equal(searched.matches.length, 1, 'auto-notes must not hide the stored resolution');
  assert.equal(searched.matches[0].memoryId, 'mem-real-fix');
  const notAMatch = await raw(base, '/api/tickets/' + created.ticket.id + '/apply', {
    method: 'POST',
    body: JSON.stringify({ memoryId: 'mem-seed-0001' }),
  });
  assert.equal(notAMatch.status, 400);
  assert.equal(notAMatch.body.error.code, 'NOT_A_MATCH');
  const applied = await api(base, '/api/tickets/' + created.ticket.id + '/apply', {
    method: 'POST',
    body: JSON.stringify({ memoryId: 'mem-real-fix' }),
  });
  assert.equal(applied.ticket.appliedMemoryId, 'mem-real-fix');
  assert.equal(applied.ticket.appliedMemoryScore, 0.9);
});
