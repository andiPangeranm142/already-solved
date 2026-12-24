// Two agents, one shared datapack - already-solved
// Mock layer only (no key, no network): the real HTTP server against a
// local mock MCP server with an in-memory memory store. Covers the
// agent switcher contract end to end:
//   - GET /api/agents lists both agents.
//   - Tickets carry an agentId (default Raka, unknown ids fall back).
//   - ?agent= filters the queue per agent.
//   - A resolution stored by Raka is found by Maya's search with
//     storedByAgent + crossAgent, applying it writes a cross-agent-reuse
//     step on the trace, and Maya's own resolve is attributed to Maya.
// The live cross-agent proof runs in scripts/live-cross-agent-e2e.js.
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
  let convSeq = 0;
  let memSeq = 0;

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

async function api(base, path, options) {
  const res = await fetch(base + path, { ...options, headers: { 'Content-Type': 'application/json', 'x-sandbox-session': 'test-sandbox-session-0001', ...((options && options.headers) || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + path + ': ' + JSON.stringify(body.error || body).slice(0, 300));
  return body;
}

async function startServer(t, mock) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-agents-'));
  process.env.MEKO_API_KEY = 'test-key';
  process.env.MEKO_ENDPOINT = 'http://127.0.0.1:' + mock.port + '/mcp';
  process.env.DATA_DIR = dataDir;
  delete process.env.MEKO_DATAPACK_ID;
  // Each test needs a fresh server module: the Meko client and the store
  // are created at require time, and the require cache would otherwise
  // hand test 2 the client pointed at test 1's (closed) mock server.
  delete require.cache[require.resolve('../server/index.js')];
  const { server } = require('../server/index.js');
  await new Promise((resolve) => server.listen(0, resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  t.after(() => { server.close(); mock.server.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  return base;
}

test('GET /api/agents lists Raka and Maya', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  const data = await api(base, '/api/agents');
  assert.equal(data.agents.length, 2);
  assert.deepEqual(data.agents.map((a) => a.id), ['raka', 'maya']);
  assert.deepEqual(data.agents.map((a) => a.name), ['Raka', 'Maya']);
  for (const agent of data.agents) {
    assert.equal(typeof agent.role, 'string');
    assert.ok(agent.role.length > 0);
    assert.equal(typeof agent.focus, 'string');
    assert.ok(agent.focus.length > 0);
  }
});

test('tickets carry an agentId: explicit, default, and unknown fallback', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);

  const maya = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'Maya ticket', agentId: 'maya', customer: 'C1', channel: 'chat', description: 'Something is broken.' }),
  });
  assert.equal(maya.ticket.agentId, 'maya');
  assert.match(maya.ticket.trace[0].detail, /Maya/);

  const fallback = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'No agent given', customer: 'C2', channel: 'email', description: 'Something else is broken.' }),
  });
  assert.equal(fallback.ticket.agentId, 'raka');

  const unknown = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'Bad agent id', agentId: 'nobody', customer: 'C3', channel: 'email', description: 'Yet another issue.' }),
  });
  assert.equal(unknown.ticket.agentId, 'raka');

  // The queue filter shows one agent's tickets only; an unknown
  // ?agent= value returns the full queue instead of one agent's.
  const mayaQueue = await api(base, '/api/tickets?agent=maya&scope=sandbox');
  assert.equal(mayaQueue.tickets.length, 1);
  assert.equal(mayaQueue.tickets[0].id, maya.ticket.id);
  const rakaQueue = await api(base, '/api/tickets?agent=raka&scope=sandbox');
  assert.equal(rakaQueue.tickets.length, 2);
  const bogusQueue = await api(base, '/api/tickets?agent=bogus&scope=sandbox');
  assert.equal(bogusQueue.tickets.length, 3);
});

test('cross-agent reuse: Raka stores, Maya finds, applies, and stores as Maya', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  const issue = {
    title: 'Invoice PDF downloads as a blank page',
    description: 'The invoice PDF downloads but every page is blank. The HTML invoice view shows the totals correctly.',
  };

  // Agent A (Raka) solves it fresh and stores the resolution.
  const createdA = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ ...issue, agentId: 'raka', customer: 'Acme Corp', channel: 'email' }),
  });
  const ticketA = createdA.ticket;
  assert.equal(ticketA.agentId, 'raka');
  const resolvedA = await api(base, '/api/tickets/' + ticketA.id + '/resolve', {
    method: 'POST',
    body: JSON.stringify({
      diagnosis: 'The PDF renderer ran before the invoice fonts loaded.',
      fix: 'Wait for font loading before rendering the PDF, then regenerate.',
      verification: 'Downloaded the PDF twice; both copies show the totals.',
      outcome: 'Resolved.',
    }),
  });
  assert.equal(resolvedA.ticket.status, 'resolved');
  assert.equal(resolvedA.ticket.resolution.agentId, 'raka');
  assert.equal(resolvedA.ticket.resolution.agentName, 'Raka');
  assert.equal(resolvedA.ticket.approval.status, 'pending');
  const approvedA = await api(base, '/api/tickets/' + ticketA.id + '/approval', { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
  assert.match(approvedA.ticket.trace.find((step) => step.step === 'resolution-stored').detail, /by Raka/);
  const memoryIdA = 'sandbox:' + ticketA.id;
  assert.equal(resolvedA.ticket.resolution.memoryId, null, 'sandbox resolve does not write shared memory');
  assert.match(resolvedA.ticket.resolution.artifactHash, /^[a-f0-9]{64}$/, 'sandbox resolve stores a decision packet artifact');
  const listed = await api(base, '/api/memories');
  assert.ok(!listed.memories.some((m) => m.id === memoryIdA), 'sandbox resolution is not listed as hosted memory');

  // Agent B (Maya) opens the same issue and searches the SAME datapack.
  const createdB = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ ...issue, agentId: 'maya', customer: 'Beta Ltd', channel: 'chat' }),
  });
  const ticketB = createdB.ticket;
  assert.equal(ticketB.agentId, 'maya');
  const search = await api(base, '/api/tickets/' + ticketB.id + '/search', { method: 'POST', body: '{}' });
  const match = search.matches.find((m) => m.memoryId === memoryIdA);
  assert.ok(match, 'Maya finds the memory Raka stored');
  assert.deepEqual(match.storedByAgent, { id: 'raka', name: 'Raka' });
  assert.equal(match.crossAgent, true);
  assert.match(search.ticket.trace.find((s) => s.step === 'memory-search').detail, /stored by Raka/);

  // Applying it writes a cross-agent reuse step on Maya's trace.
  const applied = await api(base, '/api/tickets/' + ticketB.id + '/apply', { method: 'POST', body: JSON.stringify({ memoryId: memoryIdA }) });
  assert.equal(applied.ticket.appliedMemoryId, memoryIdA);
  const reuseStep = applied.ticket.trace.find((s) => s.step === 'cross-agent-reuse');
  assert.ok(reuseStep, 'trace records the cross-agent reuse');
  assert.match(reuseStep.detail, /stored by Raka/);
  assert.match(reuseStep.detail, /Maya/);
  assert.match(applied.ticket.draftReply, /Wait for font loading/);

  // Maya resolves from memory; the new memory is attributed to Maya.
  const resolvedB = await api(base, '/api/tickets/' + ticketB.id + '/resolve', {
    method: 'POST',
    body: JSON.stringify({
      diagnosis: 'Same font-loading race as the stored fix.',
      fix: 'Wait for font loading before rendering the PDF, then regenerate.',
      verification: 'Downloaded the PDF; totals visible.',
      outcome: 'Resolved from memory.',
    }),
  });
  assert.equal(resolvedB.ticket.resolution.fromMemory, true);
  assert.equal(resolvedB.ticket.resolution.agentId, 'maya');
  assert.equal(resolvedB.ticket.resolution.agentName, 'Maya');
  assert.match(resolvedB.ticket.resolution.artifactHash, /^[a-f0-9]{64}$/);
  const listedAfter = await api(base, '/api/memories');
  assert.ok(!listedAfter.memories.some((m) => m.metadata && m.metadata.ticketId === ticketB.id), 'sandbox reuse does not pollute hosted memories');
});

test('agent switcher UI shows both agents', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.match(html, /id="agentSwitcher"/);
  assert.match(html, /data-agent-id="raka"/);
  assert.match(html, /data-agent-id="maya"/);
  assert.match(html, />Raka</);
  assert.match(html, />Maya</);
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  assert.match(appJs, /Stored by /);
  assert.match(appJs, /Cross-agent reuse/);
  assert.match(appJs, /cross-agent-reuse/);
  const agentsJs = fs.readFileSync(path.join(__dirname, '..', 'server', 'lib', 'agents.js'), 'utf8');
  assert.match(agentsJs, /raka/);
  assert.match(agentsJs, /maya/);
});
