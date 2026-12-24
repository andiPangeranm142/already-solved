// Happy path — already-solved
// Two layers:
//   1. Mock layer (always runs): the real HTTP server against a local mock
//      MCP server with an in-memory memory store. Covers the whole flow —
//      intake, search, apply, draft, send, resolve, metrics, promote,
//      memory edit, conversation log — with no key and no network.
//   2. Live layer (runs only when MEKO_API_KEY is set): the same flow
//      against the real Meko datapack, with a unique marker per run, and
//      cleanup that deletes the test-only memory (verified gone by a
//      re-list) and requests deletion of the conversations it made.
//      conversation_delete reports success but Meko may keep listing
//      the conversation afterwards, so the cleanup re-lists and reports
//      leftovers instead of assuming the delete worked.
//      The 12 seeded demo memories are left in place.
'use strict';

const test = require('node:test');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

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
  // One pre-stored resolution, like a seeded demo memory.
  const seedId = 'mem-seed-0001';
  memories.set(seedId, {
    id: seedId,
    text: 'RESOLVED: Checkout button does nothing on Safari\nCustomer: Northwind Retail | Channel: email\nSymptoms: Checkout button unresponsive on Safari 17.\nDiagnosis: Safari blocks third-party cookies, breaking the payment iframe session.\nFix applied: Set SameSite=None; Secure on the session cookie and add a Safari fallback redirect.\nVerification: Checkout completes end to end on Safari 17.\nOutcome: Resolved. No recurrence in 30 days.',
    metadata: { kind: 'resolution', demo: true, seedTicket: 'seed-01', customer: 'Northwind Retail', channel: 'email' },
    created_at: '2026-11-29T00:00:00Z',
    promoted: false,
  });

  function score(query, text) {
    const q = new Set(query.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));
    const t = text.toLowerCase();
    let hits = 0;
    for (const w of q) if (t.includes(w)) hits++;
    return q.size === 0 ? 0 : Math.round((hits / q.size) * 100) / 100;
  }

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
      if (name === 'conversation_list') {
        return send({ conversations: [...conversations.values()].map((c) => ({ id: c.id, title: c.title })) });
      }
      if (name === 'conversation_delete') {
        conversations.delete(args.conversation_id);
        return send({ status: 'deleted', conversation_id: args.conversation_id });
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
          .filter((m) => !m.promoted)
          .map((m) => ({ ...m, score: score(args.query || '', m.text), raw_similarity_score: score(args.query || '', m.text) }))
          .filter((m) => m.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, args.limit || 5);
        return send({ results });
      }
      if (name === 'memory_get_by_id') {
        const m = memories.get(args.memory_id);
        return send(m || { error: 'not_found' });
      }
      if (name === 'memory_get_all') {
        const rows = [...memories.values()].filter((m) => Boolean(m.promoted) === Boolean(args.promoted));
        // The real server returns `promoted_memories` for promoted lists.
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

// --- HTTP helper ------------------------------------------------------------

async function api(base, path, options) {
  const res = await fetch(base + path, { ...options, headers: { 'Content-Type': 'application/json', 'x-sandbox-session': 'test-sandbox-session-0001', ...((options && options.headers) || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + path + ': ' + JSON.stringify(body.error || body).slice(0, 300));
  return body;
}

async function waitForHealth(base, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const res = await fetch(base + '/api/health');
      if (res.ok) return;
    } catch { /* not up yet */ }
    if (Date.now() > deadline) throw new Error('server did not come up at ' + base);
    await new Promise((r) => setTimeout(r, 200));
  }
}

// --- Mock happy path ---------------------------------------------------------

test('happy path against mock Meko: intake to stored resolution', async (t) => {
  const mock = await createMockMeko();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-test-'));
  process.env.MEKO_API_KEY = 'test-key';
  process.env.MEKO_ENDPOINT = 'http://127.0.0.1:' + mock.port + '/mcp';
  process.env.DATA_DIR = dataDir;
  process.env.OPERATOR_TOKEN = 'test-operator-token';
  const { server } = require('../server/index.js');
  await new Promise((resolve) => server.listen(0, resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  t.after(() => { server.close(); mock.server.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });

  // Health + empty metrics.
  const health = await api(base, '/api/health');
  assert.equal(health.meko, 'connected');
  const metrics0 = await api(base, '/api/metrics');
  assert.equal(metrics0.totalResolved, 0);
  assert.equal(metrics0.reuseRate, 0);

  // Step 1: intake a repeat of the seeded Safari issue.
  const created = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Checkout button does nothing on Safari',
      customer: 'Test Customer',
      channel: 'chat',
      description: 'Customers on Safari click the checkout button and nothing happens.',
    }),
  });
  const ticket = created.ticket;
  assert.equal(ticket.status, 'open');
  assert.equal(ticket.scope, 'sandbox');
  assert.equal(ticket.conversationId, null, 'sandbox ticket does not create a hosted conversation');

  // Validation: missing title is rejected.
  await assert.rejects(
    () => api(base, '/api/tickets', { method: 'POST', body: JSON.stringify({ description: 'x' }) }),
    (err) => /400/.test(err.message),
  );

  // Step 2: search finds the seeded memory with a score.
  const search = await api(base, '/api/tickets/' + ticket.id + '/search', { method: 'POST', body: '{}' });
  assert.ok(search.matches.length >= 1, 'at least one match');
  const match = search.matches.find((m) => m.metadata.seedTicket === 'seed-01');
  assert.ok(match, 'seeded memory found');
  assert.equal(typeof match.score, 'number');
  assert.ok(match.score > 0, 'score is positive');

  // Step 3: apply the fix, draft contains the stored fix text.
  const applied = await api(base, '/api/tickets/' + ticket.id + '/apply', { method: 'POST', body: JSON.stringify({ memoryId: match.memoryId }) });
  assert.equal(applied.ticket.appliedMemoryId, match.memoryId);
  assert.match(applied.ticket.draftReply, /SameSite/);

  // Edit the draft, then send the reply.
  const edited = applied.ticket.draftReply + '\n\nEdited by the test.';
  const drafted = await api(base, '/api/tickets/' + ticket.id + '/draft', { method: 'POST', body: JSON.stringify({ text: edited }) });
  assert.equal(drafted.ticket.draftReply, edited);
  const sent = await api(base, '/api/tickets/' + ticket.id + '/send-reply', { method: 'POST', body: '{}' });
  assert.equal(sent.ticket.replySent, true);

  // Conversation log shows the sent turn.
  const conv = await api(base, '/api/tickets/' + ticket.id + '/conversation');
  assert.equal(conv.messages.length, 1);
  assert.match(conv.messages[0].output, /SameSite/);

  // Step 4: resolve stores a new memory and moves the dashboard.
  const resolved = await api(base, '/api/tickets/' + ticket.id + '/resolve', {
    method: 'POST',
    body: JSON.stringify({
      diagnosis: match.trace.diagnosis,
      fix: match.trace.fix,
      verification: match.trace.verification,
      outcome: 'Resolved from memory.',
    }),
  });
  assert.equal(resolved.ticket.status, 'resolved');
  assert.equal(resolved.ticket.resolution.memoryId, null, 'sandbox resolution stays out of shared memory');
  assert.match(resolved.ticket.resolution.artifactHash, /^[a-f0-9]{64}$/, 'decision packet artifact stored');
  assert.equal(resolved.ticket.resolution.fromMemory, true);
  assert.equal(resolved.ticket.approval.status, 'pending');
  const approved = await api(base, '/api/tickets/' + ticket.id + '/approval', { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
  assert.equal(approved.ticket.approval.status, 'approved');
  resolved.ticket = approved.ticket;
  const hostedMetrics = await api(base, '/api/metrics?scope=hosted');
  assert.equal(hostedMetrics.totalResolved, 0, 'sandbox resolve does not move hosted metrics');
  const metrics1 = await api(base, '/api/metrics?scope=sandbox');
  assert.equal(metrics1.totalResolved, 1);
  assert.equal(metrics1.memoryResolved, 1);
  assert.equal(metrics1.reuseRate, 1);
  assert.equal(metrics1.artifactPackets, 1);
  assert.ok(metrics1.minutesSaved >= 0);
  const packet = await api(base, '/api/artifacts/' + resolved.ticket.resolution.artifactHash);
  assert.equal(packet.packet.kind, 'already-solved-decision-packet');
  assert.equal(packet.packet.ticket.id, ticket.id);
  assert.match(packet.packet.resolution.fix, /SameSite/);

  // Operator promotion is the bridge into hosted evidence and memory.
  const evidence = await api(base, '/api/tickets/' + ticket.id + '/promote-evidence', { method: 'POST', body: '{}', headers: { 'x-operator-token': 'test-operator-token' } });
  assert.equal(evidence.ticket.scope, 'hosted');
  assert.ok(evidence.ticket.resolution.memoryId, 'hosted evidence memory id returned');
  resolved.ticket = evidence.ticket;
  const memories = await api(base, '/api/memories?refresh=1');
  assert.ok(memories.memories.some((m) => m.id === resolved.ticket.resolution.memoryId && m.metadata.artifactHash === resolved.ticket.resolution.artifactHash));

  // Should: promote moves it to shared knowledge. Promote is
  // operator-only, so the call carries the operator token header.
  const promoted = await api(base, '/api/tickets/' + ticket.id + '/promote', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json', 'x-operator-token': 'test-operator-token' } });
  assert.equal(promoted.ticket.promoted, true);
  const afterPromote = await api(base, '/api/memories');
  assert.ok(afterPromote.memories.some((m) => m.id === resolved.ticket.resolution.memoryId && m.promoted === true));

  // Should: edit the stored memory, correction is readable back.
  const correctedText = 'RESOLVED: Checkout button does nothing on Safari\nCustomer: Test Customer | Channel: chat\nSymptoms: Checkout button unresponsive on Safari.\nDiagnosis: Corrected diagnosis.\nFix applied: Set SameSite=None; Secure on the session cookie.\nVerification: Checked on Safari 17.\nOutcome: Resolved.';
  const updated = await api(base, '/api/memories/' + resolved.ticket.resolution.memoryId, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'x-operator-token': process.env.OPERATOR_TOKEN }, body: JSON.stringify({ text: correctedText }) });
  assert.match(updated.memory.text, /Corrected diagnosis/);
  const ticketAfter = await api(base, '/api/tickets/' + ticket.id);
  assert.ok(ticketAfter.ticket.trace.some((s) => s.step === 'memory-corrected'), 'correction is on the trace');

  // A fresh ticket (no match applied) resolves as a fresh solve.
  const fresh = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'Printer jams on the third page', customer: 'Test Customer 2', channel: 'email', description: 'The office printer jams every time on page three.' }),
  });
  await api(base, '/api/tickets/' + fresh.ticket.id + '/draft', { method: 'POST', body: JSON.stringify({ text: 'Hi, please clean the rollers.' }) });
  await api(base, '/api/tickets/' + fresh.ticket.id + '/send-reply', { method: 'POST', body: '{}' });
  await api(base, '/api/tickets/' + fresh.ticket.id + '/resolve', {
    method: 'POST',
    body: JSON.stringify({ fix: 'Cleaned the pickup rollers.', diagnosis: 'Worn rollers.', verification: 'Printed 20 pages without a jam.', outcome: 'Resolved.' }),
  });
  await api(base, '/api/tickets/' + fresh.ticket.id + '/approval', { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
  const metrics2 = await api(base, '/api/metrics?scope=sandbox');
  assert.equal(metrics2.totalResolved, 1, 'promoted ticket left sandbox metrics');
  assert.equal(metrics2.memoryResolved, 0);
  const hostedMetrics2 = await api(base, '/api/metrics?scope=hosted');
  assert.equal(hostedMetrics2.totalResolved, 1);
  assert.equal(hostedMetrics2.memoryResolved, 1);
});

// --- Live happy path ----------------------------------------------------------
// Runs only when MEKO_API_KEY is set. Uses a unique marker per run and
// deletes the test-only memory and conversation it created.

const LIVE_KEY = process.env.MEKO_API_KEY && process.env.MEKO_API_KEY !== 'test-key' ? process.env.MEKO_API_KEY : null;

test('live happy path against real Meko', { skip: !LIVE_KEY || !process.env.OPERATOR_TOKEN }, async (t) => {
  const marker = 'HAPPY-PATH-TEST-' + Date.now();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-live-'));
  const port = 34511;
  const base = 'http://127.0.0.1:' + port;
  const childEnv = { ...process.env, MEKO_API_KEY: LIVE_KEY, DATA_DIR: dataDir, PORT: String(port), OPERATOR_TOKEN: 'test-operator-token' };
  delete childEnv.MEKO_ENDPOINT; // the mock test in this file sets it; the live server must reach real Meko
  const proc = spawn('node', ['server/index.js'], {
    cwd: path.join(__dirname, '..'),
    env: childEnv,
    stdio: 'ignore',
  });
  t.after(() => { try { proc.kill(); } catch { /* already dead */ } fs.rmSync(dataDir, { recursive: true, force: true }); });
  await waitForHealth(base, 15000);

  const health = await api(base, '/api/health');
  assert.equal(health.meko, 'connected', 'live Meko must be connected');

  // Seed the demo data first (idempotent), then work a repeat ticket.
  const seed = await api(base, '/api/seed-demo', { method: 'POST', body: '{}', headers: { 'x-operator-token': process.env.OPERATOR_TOKEN } });
  assert.equal(seed.total, 12);
  const metricsBefore = await api(base, '/api/metrics');

  const created = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Checkout button does nothing on Safari',
      customer: 'Live Test',
      channel: 'chat',
      description: marker + ' Customers on Safari click the checkout button and nothing happens. Works fine in Chrome.',
    }),
  });
  const ticket = created.ticket;
  const search = await api(base, '/api/tickets/' + ticket.id + '/search', { method: 'POST', body: '{}' });
  const match = search.matches.find((m) => m.metadata && m.metadata.seedTicket === 'seed-01');
  assert.ok(match, 'seeded seed-01 memory found by live search, matches: ' + search.matches.length);
  assert.equal(typeof match.score, 'number');

  const applied = await api(base, '/api/tickets/' + ticket.id + '/apply', { method: 'POST', body: JSON.stringify({ memoryId: match.memoryId }) });
  assert.match(applied.ticket.draftReply, /SameSite/);
  await api(base, '/api/tickets/' + ticket.id + '/send-reply', { method: 'POST', body: '{}' });

  // Conversation log: Meko writes turns asynchronously, so poll until the
  // sent turn appears (up to ~45s).
  let convMessages = [];
  const convDeadline = Date.now() + 45000;
  while (Date.now() < convDeadline) {
    const conv = await api(base, '/api/tickets/' + ticket.id + '/conversation');
    convMessages = conv.messages || [];
    if (convMessages.length >= 1) break;
    await new Promise((r) => setTimeout(r, 5000));
  }
  assert.ok(convMessages.length >= 1, 'conversation log shows the sent turn');
  assert.match(convMessages[0].output || '', /SameSite/);

  const resolved = await api(base, '/api/tickets/' + ticket.id + '/resolve', {
    method: 'POST',
    body: JSON.stringify({
      diagnosis: match.trace.diagnosis,
      fix: match.trace.fix,
      verification: match.trace.verification,
      outcome: 'Resolved from memory in the live test.',
    }),
  });
  assert.equal(resolved.ticket.resolution.memoryId, null, 'sandbox resolve stays out of shared memory');
  assert.match(resolved.ticket.resolution.artifactHash, /^[a-f0-9]{64}$/, 'decision packet artifact stored');
  const evidence = await api(base, '/api/tickets/' + ticket.id + '/promote-evidence', { method: 'POST', body: '{}', headers: { 'x-operator-token': process.env.OPERATOR_TOKEN } });
  const memoryId = evidence.ticket.resolution.memoryId;
  assert.ok(memoryId, 'hosted evidence memory stored');
  const metricsAfter = await api(base, '/api/metrics');
  assert.equal(metricsAfter.totalResolved, metricsBefore.totalResolved + 1);
  assert.equal(metricsAfter.memoryResolved, metricsBefore.memoryResolved + 1);
  console.log('live happy path: seed-01 relevance=' + match.score + ' stored memory=' + memoryId);

  // Should: correct the stored memory and read the correction back.
  const correctedText = 'RESOLVED: Checkout button does nothing on Safari\nCustomer: Live Test | Channel: chat\nSymptoms: ' + marker + ' Safari checkout dead.\nDiagnosis: Corrected live diagnosis.\nFix applied: Set SameSite=None; Secure on the session cookie.\nVerification: Checked on Safari 17.\nOutcome: Resolved from memory in the live test.';
  const updated = await api(base, '/api/memories/' + memoryId, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'x-operator-token': process.env.OPERATOR_TOKEN }, body: JSON.stringify({ text: correctedText }) });
  assert.match(updated.memory.text, /Corrected live diagnosis/);
  const ticketAfter = await api(base, '/api/tickets/' + ticket.id);
  assert.ok(ticketAfter.ticket.trace.some((s) => s.step === 'memory-corrected'), 'correction is on the trace');

  // NOTE: promote is covered by the mock happy path only. Promoting is
  // one-way in Meko: a promoted memory cannot be deleted afterwards
  // (memory_delete_by_id returns memory_is_promoted), so the live test
  // deliberately does not promote its throwaway memory.

  // Cleanup: delete the test-only memory and conversation, plus any
  // auto-extracted note Meko wrote from the sent reply turn (it carries
  // the run marker in its text and no `kind` in its metadata).
  // Memories are verified deleted below (re-list must not show them).
  // Conversations are NOT assumed deleted: conversation_delete returns
  // {"status":"deleted"} but Meko keeps listing the conversation
  // afterwards (known Meko limit), so the cleanup re-lists and reports
  // leftovers instead of claiming success.
  const { createMekoClient } = require('../server/lib/meko');
  const meko = createMekoClient({ apiKey: LIVE_KEY, datapackId: process.env.MEKO_DATAPACK_ID || null });
  await meko.deleteMemory(memoryId, ticket.conversationId);
  const conv = await meko.createConversation('live test cleanup', { purpose: 'cleanup' });
  const listed = await meko.getAllMemoriesEnriched({ page: 1, pageSize: 100, promoted: false, conversationId: conv.id });
  for (const m of listed.memories) {
    if (m.text && m.text.includes(marker) && !(m.metadata && m.metadata.kind === 'resolution')) {
      await meko.deleteMemory(m.id, conv.id);
      console.log('live happy path: deleted auto-extracted note ' + m.id);
    }
  }
  const afterMemories = await meko.getAllMemoriesEnriched({ page: 1, pageSize: 100, promoted: false, conversationId: conv.id });
  const memoryStillThere = afterMemories.memories.some((m) => m.id === memoryId || (m.text && m.text.includes(marker)));
  console.log('live happy path: test memory verified deleted: ' + !memoryStillThere);
  assert.equal(memoryStillThere, false, 'test memory must be gone after cleanup');
  await meko.deleteConversation(ticket.conversationId);
  await meko.deleteConversation(conv.id);
  try {
    const remaining = await meko.listConversations(100);
    const remainingIds = (remaining?.conversations || remaining || []).map((c) => c.id || c.conversation_id).filter(Boolean);
    const leftoverConvs = [ticket.conversationId, conv.id].filter((id) => remainingIds.includes(id));
    console.log('live happy path: conversations requested for delete: ' + [ticket.conversationId, conv.id].join(', ') + '; still listed afterwards: ' + (leftoverConvs.length ? leftoverConvs.join(', ') : 'none'));
  } catch (err) {
    console.log('live happy path: could not re-list conversations after cleanup: ' + err.message);
  }
});
