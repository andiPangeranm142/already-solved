// Memories list cache: stale-while-revalidate + fetch timeout - already-solved
// Mock layer only (no key, no network): the real HTTP server against a
// local mock MCP server with an in-memory memory store, plus a delay knob
// on memory_get_all so a slow Meko can be simulated. Covers:
//   - A second GET /api/memories is served from cache (no new Meko call).
//   - A stale cache is served immediately while a background refresh runs.
//   - ?refresh=1 forces a live read.
//   - A slow Meko fetch returns a fast 503 (MEMORIES_LOADING), never hangs.
//   - A timed-out refresh falls back to the stale list (stale: true).
//   - Resolving a ticket invalidates the cache, so the new memory appears.
'use strict';

const test = require('node:test');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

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
  const calls = { getAll: 0 };
  let convSeq = 0;
  let memSeq = 0;
  let delayMs = 0;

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
      const sendDelayed = (obj) => {
        if (delayMs > 0) setTimeout(() => send(obj), delayMs);
        else send(obj);
      };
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
        calls.getAll++;
        const rows = [...memories.values()].filter((m) => Boolean(m.promoted) === Boolean(args.promoted));
        if (args.promoted) return sendDelayed({ promoted_memories: rows, total: rows.length, page: 1, total_pages: 1 });
        return sendDelayed({ memories: rows, total: rows.length, page: 1, total_pages: 1 });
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
  return new Promise((resolve) => server.listen(0, () => resolve({
    server,
    port: server.address().port,
    memories,
    calls,
    setDelay: (ms) => { delayMs = ms; },
  })));
}

async function api(base, path, options) {
  const res = await fetch(base + path, { ...options, headers: { 'Content-Type': 'application/json', 'x-sandbox-session': 'test-sandbox-session-0001', ...((options && options.headers) || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + path + ': ' + JSON.stringify(body.error || body).slice(0, 300));
  return body;
}

async function apiRaw(base, path, options) {
  const started = Date.now();
  const res = await fetch(base + path, { ...options, headers: { 'Content-Type': 'application/json', 'x-sandbox-session': 'test-sandbox-session-0001', ...((options && options.headers) || {}) } });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body, ms: Date.now() - started };
}

async function startServer(t, mock, env) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-memcache-'));
  process.env.MEKO_API_KEY = 'test-key';
  process.env.MEKO_ENDPOINT = 'http://127.0.0.1:' + mock.port + '/mcp';
  process.env.DATA_DIR = dataDir;
  delete process.env.MEKO_DATAPACK_ID;
  process.env.OPERATOR_TOKEN = 'test-operator-token';
  if (env && env.ttlMs !== undefined) process.env.MEMORIES_CACHE_TTL_MS = String(env.ttlMs);
  else delete process.env.MEMORIES_CACHE_TTL_MS;
  if (env && env.timeoutMs !== undefined) process.env.MEMORIES_FETCH_TIMEOUT_MS = String(env.timeoutMs);
  else delete process.env.MEMORIES_FETCH_TIMEOUT_MS;
  // Each test needs a fresh server module: the Meko client, the store,
  // and the cache TTL/timeout are read at require time.
  delete require.cache[require.resolve('../server/index.js')];
  const { server } = require('../server/index.js');
  await new Promise((resolve) => server.listen(0, resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  t.after(() => {
    server.close();
    mock.server.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
    delete process.env.MEMORIES_CACHE_TTL_MS;
    delete process.env.MEMORIES_FETCH_TIMEOUT_MS;
  });
  return base;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('second GET /api/memories is served from cache', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  const seeded = await api(base, '/api/seed-demo', { method: 'POST', body: '{}', headers: { 'x-operator-token': 'test-operator-token' } });
  assert.equal(seeded.created.length, 12, 'all 12 demo seeds stored in the mock');
  const afterSeed = mock.calls.getAll;
  const first = await api(base, '/api/memories');
  assert.equal(first.total, 12);
  assert.equal(first.stale, false);
  assert.ok(first.cachedAt, 'cachedAt is reported');
  assert.equal(mock.calls.getAll, afterSeed + 2, 'one list fetch = regular + promoted get_all');
  const second = await api(base, '/api/memories');
  assert.deepEqual(second.memories, first.memories);
  assert.equal(second.stale, false);
  assert.equal(mock.calls.getAll, afterSeed + 2, 'no new Meko call for the cached second read');
});

test('stale cache is served immediately while a background refresh runs', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock, { ttlMs: 600 });
  await api(base, '/api/seed-demo', { method: 'POST', body: '{}', headers: { 'x-operator-token': 'test-operator-token' } });
  const first = await api(base, '/api/memories');
  assert.equal(first.total, 12);
  const callsAfterFirst = mock.calls.getAll;
  await sleep(800); // cache is now stale (TTL 600ms)
  mock.setDelay(1200); // the background refresh is slow
  const started = Date.now();
  const stale = await api(base, '/api/memories');
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 800, 'stale list returns immediately, took ' + elapsed + 'ms');
  assert.equal(stale.stale, true);
  assert.deepEqual(stale.memories, first.memories, 'same snapshot while refreshing');
  await sleep(2200); // background refresh (1200ms delay) has finished
  assert.ok(mock.calls.getAll > callsAfterFirst, 'background refresh fetched from Meko');
  mock.setDelay(0);
});

test('?refresh=1 forces a live read', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  await api(base, '/api/seed-demo', { method: 'POST', body: '{}', headers: { 'x-operator-token': 'test-operator-token' } });
  await api(base, '/api/memories');
  const callsAfterFirst = mock.calls.getAll;
  const refreshed = await api(base, '/api/memories?refresh=1');
  assert.equal(refreshed.total, 12);
  assert.equal(refreshed.stale, false);
  assert.equal(mock.calls.getAll, callsAfterFirst + 2, 'refresh re-fetches regular + promoted');
  await api(base, '/api/memories');
  assert.equal(mock.calls.getAll, callsAfterFirst + 2, 'the next plain read uses the refreshed cache');
});

test('a slow Meko fetch returns a fast 503 instead of hanging', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock, { timeoutMs: 1500 });
  mock.setDelay(4000);
  const res = await apiRaw(base, '/api/memories');
  assert.equal(res.status, 503);
  assert.equal(res.body.error.code, 'MEMORIES_LOADING');
  assert.ok(res.ms < 3000, '503 arrives fast, took ' + res.ms + 'ms');
  assert.match(res.body.error.recovery, /Try again/);
});

test('a timed-out refresh falls back to the stale list', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock, { ttlMs: 600, timeoutMs: 1500 });
  await api(base, '/api/seed-demo', { method: 'POST', body: '{}', headers: { 'x-operator-token': 'test-operator-token' } });
  const first = await api(base, '/api/memories');
  assert.equal(first.total, 12);
  await sleep(800); // cache is now stale
  mock.setDelay(4000);
  const started = Date.now();
  const res = await apiRaw(base, '/api/memories?refresh=1');
  const elapsed = Date.now() - started;
  assert.equal(res.status, 200);
  assert.ok(elapsed < 3000, 'stale fallback returns fast, took ' + elapsed + 'ms');
  assert.equal(res.body.stale, true);
  assert.equal(res.body.total, 12);
  assert.deepEqual(res.body.memories, first.memories);
  mock.setDelay(0);
});

test('resolving a ticket invalidates the cache', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  await api(base, '/api/seed-demo', { method: 'POST', body: '{}', headers: { 'x-operator-token': 'test-operator-token' } });
  const first = await api(base, '/api/memories');
  assert.equal(first.total, 12);
  const callsAfterFirst = mock.calls.getAll;
  const created = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'VPN drops every hour', customer: 'Test Customer', channel: 'chat', description: 'The office VPN disconnects about once an hour.', scope: 'hosted' }), headers: { 'x-operator-token': 'test-operator-token' },
  });
  const resolved = await api(base, '/api/tickets/' + created.ticket.id + '/resolve', {
    method: 'POST', headers: { 'x-operator-token': 'test-operator-token' },
    body: JSON.stringify({ fix: 'Replaced the failing VPN gateway.', diagnosis: 'Gateway hardware fault.', verification: 'VPN stayed up for 24 hours.', outcome: 'Resolved.' }),
  });
  assert.equal(resolved.ticket.approval.status, 'pending');
  assert.equal(resolved.ticket.resolution.memoryId, null, 'pending hosted fix is not in shared memory yet');
  const approved = await api(base, '/api/tickets/' + created.ticket.id + '/approval', { method: 'POST', headers: { 'x-operator-token': 'test-operator-token' }, body: JSON.stringify({ action: 'approve' }) });
  assert.ok(approved.ticket.resolution.memoryId, 'approval stored a memory');
  resolved.ticket = approved.ticket;
  const second = await api(base, '/api/memories');
  assert.equal(second.total, 13);
  assert.ok(second.memories.some((m) => m.id === resolved.ticket.resolution.memoryId), 'new resolution is listed');
  assert.ok(mock.calls.getAll > callsAfterFirst, 'cache was invalidated, list re-fetched');
});
