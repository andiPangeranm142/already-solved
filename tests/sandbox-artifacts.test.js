'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { resetRateLimits } = require('../server/lib/rate-limit');
const { buildDecisionPacket, parseDecisionPacket } = require('../server/lib/decision-packet');

const OPERATOR = { 'x-operator-token': 'test-operator-token' };
const A = { 'x-sandbox-session': 'visitor-a-session-0001' };
const B = { 'x-sandbox-session': 'visitor-b-session-0002' };

function createMockMeko() {
  const memories = new Map();
  const artifacts = new Map();
  const calls = { memoryAdd: 0, artifactPut: 0, artifactGet: 0 };
  let nextId = 1;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const payload = JSON.parse(body || '{}');
      const name = payload.params && payload.params.name;
      const args = (payload.params && payload.params.arguments) || {};
      const send = (obj) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ jsonrpc: '2.0', id: payload.id, result: { content: [{ type: 'text', text: JSON.stringify(obj) }] } }));
      };
      if (name === 'conversation_create') return send({ conversation_id: 'conv-' + nextId++ });
      if (name === 'conversation_add_message') return send({ status: 'ok' });
      if (name === 'conversation_get') return send({ conversation_id: args.conversation_id, turns: [] });
      if (name === 'conversation_list') return send({ conversations: [] });
      if (name === 'memory_add') {
        calls.memoryAdd += 1;
        const id = 'mem-' + nextId++;
        memories.set(id, { id, text: args.text, metadata: args.metadata || {}, created_at: new Date().toISOString(), promoted: false });
        return send({ memory_id: id });
      }
      if (name === 'memory_search') {
        const q = String(args.query || '').toLowerCase();
        const results = [...memories.values()].map((m) => {
          const words = q.split(/\W+/).filter(Boolean);
          const hits = words.filter((w) => m.text.toLowerCase().includes(w)).length;
          return { ...m, score: words.length ? Math.min(0.95, hits / words.length) : 0 };
        }).sort((x, y) => y.score - x.score);
        return send({ results });
      }
      if (name === 'memory_get_all') return send({ memories: [...memories.values()].filter((m) => !m.promoted) });
      if (name === 'knowledge_list') return send({ memories: [...memories.values()].filter((m) => m.promoted) });
      if (name === 'memory_get_by_id') return send(memories.get(args.memory_id) || {});
      if (name === 'memory_update_by_id') {
        const m = memories.get(args.memory_id);
        if (m) m.text = args.text;
        return send(m || {});
      }
      if (name === 'memory_promote') {
        for (const id of args.memory_ids || []) if (memories.get(id)) memories.get(id).promoted = true;
        return send({ status: 'promoted' });
      }
      if (name === 'artifact_put') {
        calls.artifactPut += 1;
        const bytes = Buffer.from(args.content_base64, 'base64');
        const hash = crypto.createHash('sha256').update(bytes).digest('hex');
        artifacts.set(hash, { artifact_id: 'artifact-' + hash.slice(0, 12), content_hash: hash, filename: args.filename, content_type: args.content_type, size_bytes: bytes.length, stored_in: 'db', content_base64: args.content_base64 });
        const stored = artifacts.get(hash);
        return send({ artifact_id: stored.artifact_id, content_hash: hash, filename: stored.filename, content_type: stored.content_type, size_bytes: stored.size_bytes, stored_in: 'db' });
      }
      if (name === 'artifact_get') {
        calls.artifactGet += 1;
        const stored = artifacts.get(args.content_hash);
        if (!stored) return send({ error: 'ARTIFACT_NOT_FOUND' });
        return send(stored);
      }
      if (name === 'datapack_describe') return send({ datapack_name: 'mock', datapack_id: 'mock-id', memory_count: memories.size });
      if (name === 'track_token_usage') return send({ status: 'ok' });
      return send({ error: 'unknown_tool ' + name });
    });
  });
  return new Promise((resolve) => server.listen(0, () => resolve({ server, port: server.address().port, memories, artifacts, calls })));
}

async function startServer(t, mock) {
  resetRateLimits();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-sandbox-'));
  process.env.MEKO_API_KEY = 'mock-key';
  process.env.MEKO_ENDPOINT = 'http://127.0.0.1:' + mock.port + '/mcp';
  process.env.DATA_DIR = dataDir;
  process.env.OPERATOR_TOKEN = 'test-operator-token';
  delete process.env.MEKO_DATAPACK_ID;
  delete require.cache[require.resolve('../server/index.js')];
  const { server } = require('../server/index.js');
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => { server.close(); mock.server.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  return 'http://127.0.0.1:' + server.address().port;
}

async function raw(base, pathName, headers, options) {
  const res = await fetch(base + pathName, {
    ...(options || {}),
    headers: { 'Content-Type': 'application/json', ...(headers || {}), ...((options && options.headers) || {}) },
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
async function api(base, pathName, headers, options) {
  const r = await raw(base, pathName, headers, options);
  if (r.status >= 400) throw new Error('HTTP ' + r.status + ' ' + pathName + ': ' + JSON.stringify(r.body.error || r.body));
  return r.body;
}
async function createTicket(base, headers, title, description, agentId) {
  const created = await api(base, '/api/tickets', headers, {
    method: 'POST',
    body: JSON.stringify({ title, customer: 'Sandbox Customer', channel: 'chat', description, agentId: agentId || 'raka' }),
  });
  return created.ticket;
}
async function resolveTicket(base, headers, ticket, fix) {
  return api(base, '/api/tickets/' + ticket.id + '/resolve', headers, {
    method: 'POST',
    body: JSON.stringify({ diagnosis: 'Diagnosed in sandbox.', fix, verification: 'Verified in sandbox.', outcome: 'Resolved.' }),
  });
}

test('decision packet builder round-trips and rejects non-packets', () => {
  const packet = buildDecisionPacket({
    ticket: { id: 'tkt-1', agentId: 'raka', title: 'VPN drops', customer: 'Acme', channel: 'chat', description: 'VPN drops hourly.', createdAt: '2026-12-22T00:00:00.000Z', matches: [], draftReply: 'Draft', replySent: true, trace: [{ step: 'ticket-created', detail: 'Created.' }] },
    resolution: { outcome: 'Resolved.', diagnosis: 'Gateway fault.', fix: 'Replaced gateway.', verification: 'Stable for a day.', fromMemory: false, handleMinutes: 3, minutesSaved: 0, resolvedAt: '2026-12-22T00:03:00.000Z', agentId: 'raka', agentName: 'Raka' },
    scope: 'sandbox',
    storedAt: '2026-12-22T00:03:00.000Z',
  });
  assert.equal(packet.filename, 'decision-packet-tkt-1.json');
  assert.match(packet.contentHash, /^[a-f0-9]{64}$/);
  assert.equal(parseDecisionPacket(packet.content).ticket.id, 'tkt-1');
  assert.equal(parseDecisionPacket('{"kind":"other"}'), null);
  assert.equal(parseDecisionPacket('not json'), null);
});

test('sandbox visitors cannot see or touch each other tickets', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  const ticketA = await createTicket(base, A, 'Printer jams on page three', 'The office printer jams every time on page three.');
  const queueB = await api(base, '/api/tickets?scope=sandbox', B);
  assert.deepEqual(queueB.tickets, []);
  const queueHosted = await api(base, '/api/tickets?scope=hosted', B);
  assert.deepEqual(queueHosted.tickets, []);
  const readB = await raw(base, '/api/tickets/' + ticketA.id, B);
  assert.equal(readB.status, 404);
  const searchB = await raw(base, '/api/tickets/' + ticketA.id + '/search', B, { method: 'POST', body: '{}' });
  assert.equal(searchB.status, 404);
  const noSession = await raw(base, '/api/tickets', {}, { method: 'POST', body: JSON.stringify({ title: 'No session', description: 'No session ticket.' }) });
  assert.equal(noSession.status, 400);
  assert.equal(noSession.body.error.code, 'SANDBOX_SESSION_REQUIRED');
});

test('sandbox resolve stores packet, keeps hosted proof still, and reuses own fix', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  const first = await createTicket(base, A, 'VPN drops every hour', 'The office VPN disconnects about once an hour for remote staff.');
  const resolved = await resolveTicket(base, A, first, 'Replaced the failing VPN gateway and retested the tunnel.');
  assert.equal(resolved.ticket.approval.status, 'pending');
  const pendingSandbox = await api(base, '/api/metrics?scope=sandbox', A);
  assert.equal(pendingSandbox.totalResolved, 0, 'pending fix does not move sandbox metrics');
  assert.equal(pendingSandbox.approval.pending, 1);
  const approved = await api(base, '/api/tickets/' + first.id + '/approval', A, { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
  const hash = approved.ticket.resolution.artifactHash;
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(mock.calls.artifactPut, 2, 'pending packet plus final approved packet');
  assert.equal(mock.calls.memoryAdd, 0, 'sandbox resolve must not write shared memory');
  const hosted = await api(base, '/api/metrics?scope=hosted', A);
  assert.equal(hosted.totalResolved, 0);
  assert.equal(hosted.artifactPackets, 0);
  const sandbox = await api(base, '/api/metrics?scope=sandbox', A);
  assert.equal(sandbox.totalResolved, 1);
  assert.equal(sandbox.artifactPackets, 1);
  const packet = await api(base, '/api/artifacts/' + hash, A);
  assert.equal(packet.packet.scope, 'sandbox');
  assert.match(packet.packet.resolution.fix, /VPN gateway/);
  const packetB = await raw(base, '/api/artifacts/' + hash, B);
  assert.equal(packetB.status, 404, 'another visitor cannot read the sandbox packet');

  const second = await createTicket(base, A, 'VPN drops every hour again', 'The office VPN disconnects about once an hour for remote staff again.', 'maya');
  const search = await api(base, '/api/tickets/' + second.id + '/search', A, { method: 'POST', body: '{}' });
  const own = search.matches.find((m) => m.source === 'sandbox');
  assert.ok(own, 'own sandbox resolution is searchable');
  assert.equal(own.artifactHash, hash);
  assert.equal(own.crossAgent, true);
  const applied = await api(base, '/api/tickets/' + second.id + '/apply', A, {
    method: 'POST',
    body: JSON.stringify({ memoryId: own.memoryId, weakOverride: own.weakMatch }),
  });
  assert.match(applied.ticket.draftReply, /VPN gateway/);
});

test('hosted evidence is read-only and packet endpoint rejects bad input', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  const created = await api(base, '/api/tickets', OPERATOR, {
    method: 'POST',
    body: JSON.stringify({ title: 'Hosted proof ticket', customer: 'Proof Customer', channel: 'email', description: 'Hosted evidence description.', scope: 'hosted' }),
  });
  const hosted = created.ticket;
  const write = await raw(base, '/api/tickets/' + hosted.id + '/search', A, { method: 'POST', body: '{}' });
  assert.equal(write.status, 403);
  assert.equal(write.body.error.code, 'HOSTED_EVIDENCE_READ_ONLY');
  const resolved = await api(base, '/api/tickets/' + hosted.id + '/resolve', OPERATOR, {
    method: 'POST',
    body: JSON.stringify({ diagnosis: 'Proof diagnosis.', fix: 'Proof fix.', verification: 'Proof verified.', outcome: 'Resolved.' }),
  });
  const packet = await api(base, '/api/artifacts/' + resolved.ticket.resolution.artifactHash, B);
  assert.equal(packet.packet.scope, 'hosted', 'hosted packet is public proof');
  const bad = await raw(base, '/api/artifacts/not-a-hash', A);
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, 'BAD_ARTIFACT_HASH');
  const missing = await raw(base, '/api/artifacts/' + '0'.repeat(64), A);
  assert.equal(missing.status, 404);
});

test('operator promote-evidence bridges sandbox to hosted exactly once', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  const ticket = await createTicket(base, A, 'Invoice totals are blank', 'Invoice PDF totals render blank for every customer.');
  const resolved = await resolveTicket(base, A, ticket, 'Wait for font loading before rendering invoice totals.');
  const blocked = await raw(base, '/api/tickets/' + ticket.id + '/promote-evidence', OPERATOR, { method: 'POST', body: '{}' });
  assert.equal(blocked.status, 409, 'pending fix cannot become hosted evidence');
  const approved = await api(base, '/api/tickets/' + ticket.id + '/approval', A, { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
  resolved.ticket = approved.ticket;
  const anon = await raw(base, '/api/tickets/' + ticket.id + '/promote-evidence', A, { method: 'POST', body: '{}' });
  assert.equal(anon.status, 403);
  const promoted = await api(base, '/api/tickets/' + ticket.id + '/promote-evidence', OPERATOR, { method: 'POST', body: '{}' });
  assert.equal(promoted.ticket.scope, 'hosted');
  assert.ok(promoted.ticket.resolution.memoryId);
  assert.equal(promoted.ticket.resolution.sandboxArtifactHash, resolved.ticket.resolution.artifactHash);
  assert.notEqual(promoted.ticket.resolution.artifactHash, resolved.ticket.resolution.artifactHash);
  const hosted = await api(base, '/api/metrics?scope=hosted', B);
  assert.equal(hosted.totalResolved, 1);
  assert.equal(hosted.artifactPackets, 1);
  const again = await api(base, '/api/tickets/' + ticket.id + '/promote-evidence', OPERATOR, { method: 'POST', body: '{}' });
  assert.equal(again.alreadyHosted, true);
  const hostedAfter = await api(base, '/api/metrics?scope=hosted', B);
  assert.equal(hostedAfter.totalResolved, 1, 'second promotion does not double count');
  const memories = await api(base, '/api/memories?refresh=1', B);
  assert.ok(memories.memories.some((m) => m.metadata.artifactHash === promoted.ticket.resolution.artifactHash));
});

test('seed demo is operator-only', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  const anon = await raw(base, '/api/seed-demo', A, { method: 'POST', body: '{}' });
  assert.equal(anon.status, 403);
  assert.equal(mock.memories.size, 0);
  const seeded = await api(base, '/api/seed-demo', OPERATOR, { method: 'POST', body: '{}' });
  assert.equal(seeded.created.length + seeded.skipped.length, 12);
});
