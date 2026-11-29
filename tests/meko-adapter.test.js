// Meko adapter contract — already-solved
// Runs against a local mock MCP server (no live Meko, no key). Pins the
// adapter behaviours the product depends on:
//   - SSE frames and plain-JSON bodies both parse.
//   - A validation error hidden in an HTTP-200 text payload is detected.
//   - JSON-RPC errors and isError results surface as MekoError.
//   - An unreachable endpoint surfaces as MEKO_UNREACHABLE, not a crash.
//   - Memory rows normalize (score, metadata string vs object, id fields).
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createMekoClient, MekoError, parseSse, extractText, normalizeMemory } = require('../server/lib/meko');

function sseResult(id, textObj) {
  const payload = {
    jsonrpc: '2.0', id,
    result: { content: [{ type: 'text', text: typeof textObj === 'string' ? textObj : JSON.stringify(textObj) }] },
  };
  return 'event: message\ndata: ' + JSON.stringify(payload) + '\n\n';
}

// Mock MCP server. `behavior` decides what tools/call returns.
function startMock(behavior) {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      let parsed = {};
      try { parsed = JSON.parse(body); } catch { /* ignore */ }
      if (parsed.method === 'initialize') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.end(sseResult(parsed.id, { protocolVersion: '2024-11-05', serverInfo: { name: 'mock-meko', version: '3.2.4' }, capabilities: {} }));
        return;
      }
      if (parsed.method === 'tools/call') {
        behavior(req, res, parsed);
        return;
      }
      res.writeHead(400);
      res.end('unknown method');
    });
  });
  return new Promise((resolve) => server.listen(0, () => resolve({ server, port: server.address().port })));
}

function clientFor(port, apiKey) {
  return createMekoClient({ apiKey: apiKey || 'test-key', endpoint: 'http://127.0.0.1:' + port + '/mcp' });
}

test('parseSse extracts data frames and plain JSON bodies', () => {
  const sse = 'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"ok":true}}\n\ndata: {"jsonrpc":"2.0","id":2,"result":{"ok":2}}\n\n';
  const msgs = parseSse(sse);
  assert.equal(msgs.length, 2);
  assert.equal(msgs[0].result.ok, true);
  assert.deepEqual(parseSse('{"jsonrpc":"2.0","id":1,"result":{"ok":true}}'), [{ jsonrpc: '2.0', id: 1, result: { ok: true } }]);
  assert.deepEqual(parseSse(''), []);
});

test('extractText joins content blocks', () => {
  assert.equal(extractText({ result: { content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] } }), 'a\nb');
  assert.equal(extractText({ result: 'plain' }), 'plain');
});

test('isResolutionMemory filters Meko auto-extracted turn notes', () => {
  const { isResolutionMemory } = require('../server/lib/meko');
  assert.equal(isResolutionMemory({ metadata: { kind: 'resolution', demo: true } }), true);
  assert.equal(isResolutionMemory({ metadata: {} }), true);
  assert.equal(isResolutionMemory({ metadata: null }), true);
  // Auto-extracted notes carry metadata with no kind and no fix.
  assert.equal(isResolutionMemory({ metadata: { meko_datapack_id: 'x' } }), false);
  assert.equal(isResolutionMemory(null), false);
});

test('normalizeMemory handles score fields, metadata string vs object, id fields', () => {
  const m = normalizeMemory({
    id: 'mem-1', text: 'RESOLVED: x', score: 0.31, raw_similarity_score: 0.6,
    metadata: '{"kind":"resolution","demo":true}', created_at: '2026-11-29T00:00:00Z', run_id: 'run-1',
  });
  assert.equal(m.id, 'mem-1');
  assert.equal(m.score, 0.31);
  assert.equal(m.rawSimilarityScore, 0.6);
  assert.equal(m.metadata.kind, 'resolution');
  assert.equal(m.metadata.demo, true);
  assert.equal(m.createdAt, '2026-11-29T00:00:00Z');
  const m2 = normalizeMemory({ memory_id: 'mem-2', memory: 'text here', score: null, metadata: { kind: 'resolution' } });
  assert.equal(m2.id, 'mem-2');
  assert.equal(m2.text, 'text here');
  assert.equal(m2.score, null);
  assert.equal(normalizeMemory(null), null);
});

test('callTool succeeds on an SSE success payload', async () => {
  const { server, port } = await startMock((req, res, parsed) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.end(sseResult(parsed.id, { id: 'conv-1', title: 'hello' }));
  });
  try {
    const client = clientFor(port);
    const out = await client.callTool('conversation_create', { title: 'hello' });
    assert.equal(out.parsed.id, 'conv-1');
  } finally { server.close(); }
});

test('callTool detects a validation error hidden in an HTTP-200 text payload', async () => {
  const { server, port } = await startMock((req, res, parsed) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.end(sseResult(parsed.id, { error: 'datapack_id_required' }));
  });
  try {
    const client = clientFor(port);
    await assert.rejects(
      () => client.callTool('memory_search', { query: 'x' }),
      (err) => err instanceof MekoError && err.code === 'MEKO_VALIDATION' && /datapack_id_required/.test(err.message),
    );
  } finally { server.close(); }
});

test('callTool surfaces a JSON-RPC error as MekoError', async () => {
  const { server, port } = await startMock((req, res, parsed) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.end('event: message\ndata: ' + JSON.stringify({ jsonrpc: '2.0', id: parsed.id, error: { code: -32602, message: 'Invalid params: memory_id is required' } }) + '\n\n');
  });
  try {
    const client = clientFor(port);
    await assert.rejects(
      () => client.callTool('memory_get_by_id', {}),
      (err) => err instanceof MekoError && err.code === 'MEKO_ERROR' && /Invalid params/.test(err.message),
    );
  } finally { server.close(); }
});

test('callTool surfaces an isError result as MEKO_VALIDATION', async () => {
  const { server, port } = await startMock((req, res, parsed) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const payload = { jsonrpc: '2.0', id: parsed.id, result: { isError: true, content: [{ type: 'text', text: 'Validation error: memory_id must be a valid UUID' }] } };
    res.end('event: message\ndata: ' + JSON.stringify(payload) + '\n\n');
  });
  try {
    const client = clientFor(port);
    await assert.rejects(
      () => client.callTool('memory_get_by_id', { memory_id: 'nope' }),
      (err) => err instanceof MekoError && err.code === 'MEKO_VALIDATION',
    );
  } finally { server.close(); }
});

test('callTool surfaces an HTTP error status as MekoError', async () => {
  const { server, port } = await startMock((req, res) => {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('internal error');
  });
  try {
    const client = clientFor(port);
    await assert.rejects(
      () => client.callTool('memory_search', { query: 'x' }),
      (err) => err instanceof MekoError && err.status === 500,
    );
  } finally { server.close(); }
});

test('unreachable endpoint surfaces as MEKO_UNREACHABLE with recovery text', async () => {
  const client = createMekoClient({ apiKey: 'test-key', endpoint: 'http://127.0.0.1:1/mcp' });
  await assert.rejects(
    () => client.callTool('memory_search', { query: 'x' }),
    (err) => err instanceof MekoError && err.code === 'MEKO_UNREACHABLE' && /Check your connection/.test(err.recovery),
  );
});

test('missing API key surfaces as MEKO_NOT_CONFIGURED before any fetch', async () => {
  const client = createMekoClient({ apiKey: '' });
  await assert.rejects(
    () => client.callTool('memory_search', { query: 'x' }),
    (err) => err instanceof MekoError && err.code === 'MEKO_NOT_CONFIGURED',
  );
});

test('searchMemory normalizes result rows', async () => {
  const { server, port } = await startMock((req, res, parsed) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.end(sseResult(parsed.id, {
      results: [
        { id: 'mem-9', text: 'RESOLVED: test', score: 0.42, raw_similarity_score: 0.71, metadata: '{"kind":"resolution"}', created_at: '2026-11-29T00:00:00Z' },
      ],
    }));
  });
  try {
    const client = clientFor(port);
    const out = await client.searchMemory({ query: 'test', conversationId: 'conv-1', limit: 5 });
    assert.equal(out.results.length, 1);
    assert.equal(out.results[0].id, 'mem-9');
    assert.equal(out.results[0].score, 0.42);
    assert.equal(out.results[0].metadata.kind, 'resolution');
  } finally { server.close(); }
});
