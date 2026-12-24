'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { resetRateLimits } = require('../server/lib/rate-limit');
const { estimateContextTokens, computeComparison } = require('../server/lib/metrics');
const { listDocuments } = require('../scripts/ingest-knowledge');

const A = { 'x-sandbox-session': 'approval-visitor-a-0001' };
const B = { 'x-sandbox-session': 'approval-visitor-b-0002' };

function createMockMeko() {
  const memories = new Map();
  const artifacts = new Map();
  const uploads = new Map();
  const calls = { memoryAdd: 0, contextSearch: 0, knowledgeSearch: 0 };
  let nextId = 1;
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/upload/')) {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const bytes = Buffer.concat(chunks);
        uploads.set(req.url, bytes);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{}');
      });
      return;
    }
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
      const memoryRows = () => [...memories.values()].map((m) => ({ ...m, score: 0.8 }));
      const knowledgeRows = () => [{
        document_id: 'doc-checkout', filename: 'checkout-and-payments.md', title: 'Checkout and payments runbook',
        chunk_text: 'Safari blocks third-party cookies. Cross-site session cookies need SameSite=None and Secure, or use a full-page checkout redirect.',
        score: 0.82,
      }];
      const conversationRows = () => [{
        conversation_id: 'conv-old', title: 'Past Safari checkout conversation',
        text: 'A past conversation discussed a dead Safari checkout button and a missing iframe session.',
        score: 0.61,
      }];
      if (name === 'conversation_create') return send({ conversation_id: 'conv-' + nextId++ });
      if (name === 'conversation_add_message') return send({ status: 'ok' });
      if (name === 'conversation_get') return send({ conversation_id: args.conversation_id, turns: [] });
      if (name === 'conversation_list') return send({ conversations: [] });
      if (name === 'context_search') {
        calls.contextSearch += 1;
        return send({ memory: memoryRows(), knowledge_base: knowledgeRows(), conversation: conversationRows(), match_quality: 'high' });
      }
      if (name === 'knowledgebase_search') {
        calls.knowledgeSearch += 1;
        return send({ results: knowledgeRows() });
      }
      if (name === 'knowledgebase_upload_document') {
        if (uploads.has('hash:' + args.content_hash)) return send({ already_uploaded: true, key: 'doc-' + args.content_hash.slice(0, 12) });
        uploads.set('hash:' + args.content_hash, Buffer.alloc(0));
        return send({
          key: 'doc-' + args.content_hash.slice(0, 12),
          url: 'http://127.0.0.1:' + server.address().port + '/upload/' + args.content_hash,
          fields: { key: 'doc-' + args.content_hash.slice(0, 12), policy: 'mock-policy', 'x-amz-checksum-sha256': args.content_hash },
        });
      }
      if (name === 'knowledgebase_document_status') return send({ state: 'completed' });
      if (name === 'memory_add') {
        calls.memoryAdd += 1;
        const id = 'mem-' + nextId++;
        memories.set(id, { id, text: args.text, metadata: args.metadata || {}, created_at: new Date().toISOString(), promoted: false });
        return send({ memory_id: id });
      }
      if (name === 'memory_search') return send({ results: memoryRows() });
      if (name === 'memory_get_all') return send({ memories: [...memories.values()].filter((m) => !m.promoted) });
      if (name === 'knowledge_list') return send({ memories: [...memories.values()].filter((m) => m.promoted) });
      if (name === 'memory_get_by_id') return send(memories.get(args.memory_id) || {});
      if (name === 'artifact_put') {
        const bytes = Buffer.from(args.content_base64, 'base64');
        const hash = crypto.createHash('sha256').update(bytes).digest('hex');
        artifacts.set(hash, { artifact_id: 'artifact-' + hash.slice(0, 12), content_hash: hash, filename: args.filename, content_type: args.content_type, size_bytes: bytes.length, stored_in: 'db', content_base64: args.content_base64 });
        const stored = artifacts.get(hash);
        return send({ artifact_id: stored.artifact_id, content_hash: hash, filename: stored.filename, content_type: stored.content_type, size_bytes: stored.size_bytes, stored_in: 'db' });
      }
      if (name === 'artifact_get') return send(artifacts.get(args.content_hash) || { error: 'ARTIFACT_NOT_FOUND' });
      if (name === 'datapack_describe') return send({ datapack_name: 'mock', datapack_id: 'mock-id', memory_count: memories.size });
      return send({ error: 'unknown_tool ' + name });
    });
  });
  return new Promise((resolve) => server.listen(0, () => resolve({ server, port: server.address().port, memories, artifacts, uploads, calls })));
}

async function startServer(t, mock) {
  resetRateLimits();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-approval-'));
  process.env.MEKO_API_KEY = 'test-key';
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
async function createTicket(base, headers, title, description) {
  const created = await api(base, '/api/tickets', headers, {
    method: 'POST',
    body: JSON.stringify({ title, customer: 'Sandbox Customer', channel: 'chat', description }),
  });
  return created.ticket;
}
async function resolveTicket(base, headers, ticket, fix) {
  return api(base, '/api/tickets/' + ticket.id + '/resolve', headers, {
    method: 'POST',
    body: JSON.stringify({ diagnosis: 'Diagnosed.', fix, verification: 'Verified.', outcome: 'Resolved.' }),
  });
}

test('context tokens and comparison metrics are measured, legacy stays n/a', () => {
  assert.equal(estimateContextTokens('abcd'), 1);
  assert.equal(estimateContextTokens('abcde'), 2);
  const comparison = computeComparison([
    { fromMemory: false, handleMinutes: 4 },
    { fromMemory: true, handleMinutes: 1, steps: 6, contextTokensRetrieved: 120, consistencyScore: 0.9 },
  ]);
  assert.equal(comparison.firstTime.count, 1);
  assert.equal(comparison.firstTime.avgSteps, null);
  assert.equal(comparison.firstTime.stepsMeasured, 0);
  assert.equal(comparison.repeat.avgContextTokens, 120);
  assert.equal(comparison.repeat.avgConsistency, 0.9);
});

test('product knowledge documents are real files with stable hashes', () => {
  const docs = listDocuments();
  assert.equal(docs.length, 4);
  for (const doc of docs) {
    assert.ok(doc.sizeBytes > 500, doc.filename);
    assert.match(doc.contentHash, /^[a-f0-9]{64}$/);
    assert.ok(!doc.content.toString('utf8').includes('\u2014'), 'no em dash in ' + doc.filename);
  }
});

test('search labels memory, product knowledge, and conversation; non-fixes cannot apply', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  const ticket = await createTicket(base, A, 'Checkout button does nothing on Safari', 'Safari checkout click does nothing in the payment iframe.');
  const search = await api(base, '/api/tickets/' + ticket.id + '/search', A, { method: 'POST', body: '{}' });
  assert.equal(mock.calls.contextSearch, 1);
  const doc = search.matches.find((m) => m.source === 'knowledge-doc');
  const conv = search.matches.find((m) => m.source === 'conversation');
  assert.ok(doc && doc.canApply === false && doc.verifiedFix === false);
  assert.ok(conv && conv.canApply === false);
  assert.ok(search.searchMetrics.retrievedContextTokens > 0);
  assert.equal(search.searchMetrics.sources.productKnowledge, 1);
  assert.equal(search.searchMetrics.sources.conversations, 1);
  const blocked = await raw(base, '/api/tickets/' + ticket.id + '/apply', A, {
    method: 'POST', body: JSON.stringify({ memoryId: doc.memoryId }),
  });
  assert.equal(blocked.status, 400);
  assert.equal(blocked.body.error.code, 'NOT_A_VERIFIED_FIX');
});

test('approval queue: pending hidden, edit-approve searchable, reject never counts', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  const first = await createTicket(base, A, 'VPN drops every hour', 'The office VPN disconnects about once an hour.');
  const resolved = await resolveTicket(base, A, first, 'Draft fix that needs review.');
  assert.equal(resolved.ticket.approval.status, 'pending');
  assert.equal(resolved.metrics.totalResolved, 0);

  const second = await createTicket(base, A, 'VPN drops every hour again', 'The office VPN disconnects about once an hour again.');
  const pendingSearch = await api(base, '/api/tickets/' + second.id + '/search', A, { method: 'POST', body: '{}' });
  assert.ok(!pendingSearch.matches.some((m) => m.source === 'sandbox'), 'pending fix is not searchable');

  const otherVisitor = await raw(base, '/api/tickets/' + first.id + '/approval', B, {
    method: 'POST', body: JSON.stringify({ action: 'approve' }),
  });
  assert.equal(otherVisitor.status, 404, 'another sandbox visitor cannot review');

  const edited = await api(base, '/api/tickets/' + first.id + '/approval', A, {
    method: 'POST',
    body: JSON.stringify({ action: 'edit-approve', fix: 'Replaced the failing VPN gateway and retested the tunnel.', diagnosis: 'Gateway fault.', verification: 'Stable for a day.', outcome: 'Resolved.' }),
  });
  assert.equal(edited.ticket.approval.status, 'approved');
  assert.equal(edited.ticket.approval.edited, true);
  assert.equal(edited.metrics.totalResolved, 1);
  const again = await api(base, '/api/tickets/' + first.id + '/approval', A, {
    method: 'POST', body: JSON.stringify({ action: 'approve' }),
  });
  assert.equal(again.alreadyApproved, true);
  assert.equal(again.metrics.totalResolved, 1, 'approval is idempotent');
  const rejectAfter = await raw(base, '/api/tickets/' + first.id + '/approval', A, {
    method: 'POST', body: JSON.stringify({ action: 'reject' }),
  });
  assert.equal(rejectAfter.status, 409);

  const approvedSearch = await api(base, '/api/tickets/' + second.id + '/search', A, { method: 'POST', body: '{}' });
  const own = approvedSearch.matches.find((m) => m.source === 'sandbox');
  assert.ok(own, 'approved edited fix is searchable');
  assert.match(own.trace.fix, /VPN gateway/);

  const third = await createTicket(base, A, 'Printer jams', 'The printer jams on page three.');
  await resolveTicket(base, A, third, 'Unreviewed printer guess.');
  const rejected = await api(base, '/api/tickets/' + third.id + '/approval', A, {
    method: 'POST', body: JSON.stringify({ action: 'reject', note: 'Not proven.' }),
  });
  assert.equal(rejected.ticket.approval.status, 'rejected');
  const metrics = await api(base, '/api/metrics?scope=sandbox', A);
  assert.equal(metrics.totalResolved, 1, 'rejected fix never counts');
  assert.equal(metrics.approval.rejected, 1);
  assert.ok(metrics.comparison.firstTime.avgSteps > 0);
  assert.ok(metrics.comparison.firstTime.contextTokensMeasured >= 0);
});

test('knowledge ingestion upload is content-addressed and idempotent', async (t) => {
  const mock = await createMockMeko();
  t.after(() => mock.server.close());
  const { createMekoClient } = require('../server/lib/meko');
  const meko = createMekoClient({ apiKey: 'test-key', endpoint: 'http://127.0.0.1:' + mock.port + '/mcp' });
  const doc = listDocuments()[0];
  const first = await meko.uploadKnowledgeDocument({ filename: doc.filename, content: doc.content, conversationId: 'conv-1' });
  assert.equal(first.alreadyUploaded, false);
  assert.equal(first.contentHash, doc.contentHash);
  const status = await meko.knowledgeDocumentStatus({ documentKey: first.documentKey, conversationId: 'conv-1' });
  assert.equal(status.state, 'completed');
  const second = await meko.uploadKnowledgeDocument({ filename: doc.filename, content: doc.content, conversationId: 'conv-1' });
  assert.equal(second.alreadyUploaded, true);
});
