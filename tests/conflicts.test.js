// Conflict detection — already-solved
// Mock layer only (no key, no network): the real HTTP server against a
// local mock MCP server with an in-memory memory store. Covers:
//   - The fingerprint rule: normalization, stemming, Dice/Jaccard
//     thresholds, and the measured examples from docs/conflicts.md.
//   - findConflicts grouping: two disagreeing fixes form one group,
//     a reworded same fix does not, seeds (no fingerprint) never do,
//     three disagreeing fixes form one group, group ids are stable.
//   - The full mock flow: Raka stores fix A, Maya stores fix B for the
//     same issue, a third ticket's search surfaces the conflict,
//     picking B writes a conflict-resolved step and drafts B's fix,
//     dismissing writes conflict-dismissed and hides the group on
//     re-search.
//   - The conflict panel exists in the frontend (markers in app.js,
//     styles.css, index.html).
// The live proof runs in scripts/live-conflict-e2e.sh.
'use strict';

const test = require('node:test');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const conflicts = require('../server/lib/conflicts');
const { resetRateLimits } = require('../server/lib/rate-limit');

// --- Mock MCP server (same harness shape as tests/agents.test.js) --------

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
  resetRateLimits();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-conflicts-'));
  process.env.MEKO_API_KEY = 'test-key';
  process.env.MEKO_ENDPOINT = 'http://127.0.0.1:' + mock.port + '/mcp';
  process.env.DATA_DIR = dataDir;
  delete process.env.MEKO_DATAPACK_ID;
  process.env.OPERATOR_TOKEN = 'test-operator-token';
  delete require.cache[require.resolve('../server/index.js')];
  const { server } = require('../server/index.js');
  await new Promise((resolve) => server.listen(0, resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  t.after(() => { server.close(); mock.server.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  return base;
}

// --- Rule unit tests --------------------------------------------------------

// The measured examples from docs/conflicts.md. These pin the
// thresholds: if the numbers move, the rule changed on purpose.
const SSO_TITLE = 'SSO login loops back to the sign-in page';
const SSO_DESC_A = 'After the company enabled SAML, users who sign in with SSO are sent back to the sign-in page in a loop. Clearing cookies does not help. Password login still works.';
const SSO_DESC_B = 'SSO login keeps looping back to the sign-in page since SAML was enabled. Cookies cleared, still loops. Password sign-in works fine.';
const SSO_FIX_A = 'The SAML assertion consumer URL in the identity provider still pointed at the old callback. Updated the ACS URL to the new callback and re-tested SSO login.';
const SSO_FIX_B = 'Disable SAML SSO for now and switch everyone to password login until the identity provider is reconfigured. Re-enable SSO after the callback is fixed.';
const SSO_FIX_A_REWORDED = 'The SAML assertion consumer URL pointed at the old callback, so I updated the ACS URL to the new callback and tested SSO login again.';

test('issue fingerprint: normalization, stemming, sorted unique tokens', () => {
  const tokens = conflicts.issueTokens('SSO Login Loops!', 'sso login loops and loops.');
  assert.deepEqual(tokens, ['login', 'loop', 'sso']);
  // Deterministic: same input, same fingerprint; different input, different.
  const fp = conflicts.issueFingerprint(tokens);
  assert.equal(conflicts.issueFingerprint(conflicts.issueTokens('SSO Login Loops!', 'sso login loops and loops.')), fp);
  assert.notEqual(conflicts.issueFingerprint(conflicts.issueTokens(SSO_TITLE, SSO_DESC_A)), fp);
});

test('thresholds: same issue reworded scores high, different issues low', () => {
  const a = conflicts.issueTokens(SSO_TITLE, SSO_DESC_A);
  const b = conflicts.issueTokens(SSO_TITLE, SSO_DESC_B);
  const diceAB = conflicts.dice(a, b);
  assert.ok(diceAB >= conflicts.PROBLEM_DICE_MIN, 'same issue reworded Dice ' + diceAB.toFixed(2) + ' should clear ' + conflicts.PROBLEM_DICE_MIN);
  assert.ok(conflicts.sameProblem(a, b));

  const seed01 = conflicts.issueTokens('Checkout button does nothing on Safari', 'Customers on Safari click the checkout button and nothing happens. No error shown. Works fine in Chrome and Firefox.');
  const seed02 = conflicts.issueTokens('Invoice PDF shows the wrong tax rate', 'Invoices for EU customers show 0% tax even though the customer has a valid VAT number on file. The totals are wrong.');
  assert.ok(conflicts.dice(a, seed01) < conflicts.PROBLEM_DICE_MIN, 'different issue must stay below the threshold');
  assert.ok(conflicts.dice(seed01, seed02) < conflicts.PROBLEM_DICE_MIN);
  assert.ok(!conflicts.sameProblem(a, seed01));
});

test('thresholds: different fixes score low, the same fix reworded high', () => {
  assert.ok(conflicts.differentFix(SSO_FIX_A, SSO_FIX_B), 'different fixes must count as different');
  assert.ok(conflicts.jaccard(conflicts.tokenize(SSO_FIX_A), conflicts.tokenize(SSO_FIX_B)) < conflicts.FIX_JACCARD_MAX);
  assert.ok(!conflicts.differentFix(SSO_FIX_A, SSO_FIX_A_REWORDED), 'same fix reworded must not count as different');
});

function match(memoryId, issueTokens, fix, storedByAgent) {
  return {
    memoryId,
    title: 'Stored resolution',
    score: 0.8,
    metadata: issueTokens ? { issueTokens } : {},
    trace: { fix },
    storedByAgent: storedByAgent || null,
    createdAt: '2026-12-06T00:00:00.000Z',
  };
}

test('findConflicts: two disagreeing fixes form one group, seeds never do', () => {
  const tokensA = conflicts.issueTokens(SSO_TITLE, SSO_DESC_A);
  const tokensB = conflicts.issueTokens(SSO_TITLE, SSO_DESC_B);
  const groups = conflicts.findConflicts([
    match('mem-a', tokensA, SSO_FIX_A, { id: 'raka', name: 'Raka' }),
    match('mem-b', tokensB, SSO_FIX_B, { id: 'maya', name: 'Maya' }),
    match('mem-seed', null, 'Set SameSite=None; Secure on the session cookie.', null),
  ]);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].memberIds, ['mem-a', 'mem-b']);
  assert.equal(groups[0].members.length, 2);
  assert.match(groups[0].id, /^cf-[0-9a-f]{12}$/);
  // Group id is stable across calls with the same members.
  assert.equal(conflicts.findConflicts([
    match('mem-b', tokensB, SSO_FIX_B, { id: 'maya', name: 'Maya' }),
    match('mem-a', tokensA, SSO_FIX_A, { id: 'raka', name: 'Raka' }),
  ])[0].id, groups[0].id);
});

test('findConflicts: a reworded same fix is not a conflict', () => {
  const tokensA = conflicts.issueTokens(SSO_TITLE, SSO_DESC_A);
  const tokensB = conflicts.issueTokens(SSO_TITLE, SSO_DESC_B);
  const groups = conflicts.findConflicts([
    match('mem-a', tokensA, SSO_FIX_A, { id: 'raka', name: 'Raka' }),
    match('mem-b', tokensB, SSO_FIX_A_REWORDED, { id: 'maya', name: 'Maya' }),
  ]);
  assert.deepEqual(groups, []);
});

test('findConflicts: three disagreeing fixes form one group', () => {
  const tokensA = conflicts.issueTokens(SSO_TITLE, SSO_DESC_A);
  const tokensB = conflicts.issueTokens(SSO_TITLE, SSO_DESC_B);
  const fixC = 'Route SSO through a different identity provider entirely and retire the old SAML setup.';
  const groups = conflicts.findConflicts([
    match('mem-a', tokensA, SSO_FIX_A, { id: 'raka', name: 'Raka' }),
    match('mem-b', tokensB, SSO_FIX_B, { id: 'maya', name: 'Maya' }),
    match('mem-c', tokensA, fixC, { id: 'raka', name: 'Raka' }),
  ]);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].memberIds, ['mem-a', 'mem-b', 'mem-c']);
});

// --- Relevance gate -----------------------------------------------------------
// Measured live 6 Dec 2026 (see docs/conflicts.md): the same two SSO
// memories scored 0.84 / 0.43 on an SSO ticket (top 0.84) and 0.33 /
// 0.32 on a Safari-checkout ticket (top seed 0.75). The gate uses the
// group's BEST member score: on their own issue the two fixes score
// very differently (0.84 vs 0.43), so a worst-score gate would hide a
// real conflict.

function scoredMatch(memoryId, tokens, fix, score) {
  return {
    memoryId,
    title: 'Stored resolution',
    score,
    metadata: tokens ? { issueTokens: tokens } : {},
    trace: { fix },
    storedByAgent: null,
    createdAt: '2026-12-06T00:00:00.000Z',
  };
}

function seedMatch(memoryId, score) {
  return {
    memoryId,
    title: 'Seed resolution',
    score,
    metadata: {},
    trace: { fix: 'Seed fix.' },
    storedByAgent: null,
    createdAt: '2026-12-06T00:00:00.000Z',
  };
}

test('relevance gate: the measured true positive shows, the false positive hides', () => {
  const tokensA = conflicts.issueTokens(SSO_TITLE, SSO_DESC_A);
  const tokensB = conflicts.issueTokens(SSO_TITLE, SSO_DESC_B);
  // Live: on an SSO ticket the SSO memories scored 0.84 / 0.43, top 0.84.
  const shown = conflicts.findConflicts([
    scoredMatch('mem-b', tokensB, SSO_FIX_B, 0.84),
    scoredMatch('mem-a', tokensA, SSO_FIX_A, 0.43),
  ]);
  assert.equal(shown.length, 1);
  assert.equal(shown[0].bestScore, 0.84);
  assert.deepEqual(shown[0].memberIds, ['mem-a', 'mem-b']);
  // Live: on a Safari-checkout ticket the same memories scored 0.33 /
  // 0.32 against a 0.75 top seed -> the panel must not appear.
  const hidden = conflicts.findConflicts([
    seedMatch('mem-seed', 0.75),
    scoredMatch('mem-b', tokensB, SSO_FIX_B, 0.33),
    scoredMatch('mem-a', tokensA, SSO_FIX_A, 0.32),
  ]);
  assert.deepEqual(hidden, []);
});

test('relevance gate: boundaries of the absolute and relative bars', () => {
  const tokensA = conflicts.issueTokens(SSO_TITLE, SSO_DESC_A);
  const tokensB = conflicts.issueTokens(SSO_TITLE, SSO_DESC_B);
  const pair = (best, other) => [
    scoredMatch('mem-b', tokensB, SSO_FIX_B, best),
    scoredMatch('mem-a', tokensA, SSO_FIX_A, other),
  ];
  // Best exactly at the absolute floor, top 0.75: 0.50 >= max(0.50, 0.45) -> shown.
  assert.equal(conflicts.findConflicts([seedMatch('mem-seed', 0.75), ...pair(0.5, 0.4)]).length, 1);
  // Just below the floor -> hidden.
  assert.deepEqual(conflicts.findConflicts([seedMatch('mem-seed', 0.75), ...pair(0.49, 0.4)]), []);
  // Above the floor but below the relative bar (0.55 < 0.6 x 1.00) -> hidden.
  assert.deepEqual(conflicts.findConflicts([seedMatch('mem-seed', 1.0), ...pair(0.55, 0.5)]), []);
  // Exactly on the relative bar (0.60 >= 0.6 x 1.00) -> shown.
  assert.equal(conflicts.findConflicts([seedMatch('mem-seed', 1.0), ...pair(0.6, 0.5)]).length, 1);
  // The relative bar uses the search top, not the group best: a group
  // that IS the top match clears the relative bar at the floor.
  assert.equal(conflicts.findConflicts(pair(0.5, 0.45)).length, 1);
});

test('relevance gate: null scores count as no signal, so the group hides', () => {
  const tokensA = conflicts.issueTokens(SSO_TITLE, SSO_DESC_A);
  const tokensB = conflicts.issueTokens(SSO_TITLE, SSO_DESC_B);
  assert.deepEqual(conflicts.findConflicts([
    scoredMatch('mem-b', tokensB, SSO_FIX_B, null),
    scoredMatch('mem-a', tokensA, SSO_FIX_A, null),
  ]), []);
});

// --- Full mock flow -----------------------------------------------------------

async function storeResolution(base, ticket, fix, diagnosis, promoteEvidence) {
  const resolved = await api(base, '/api/tickets/' + ticket.id + '/resolve', {
    method: 'POST',
    body: JSON.stringify({
      diagnosis: diagnosis || 'Diagnosed during this ticket.',
      fix,
      verification: 'Verified by re-testing the reported flow.',
      outcome: 'Resolved.',
    }),
  });
  const approved = await api(base, '/api/tickets/' + ticket.id + '/approval', { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
  if (!promoteEvidence) return approved;
  return api(base, '/api/tickets/' + ticket.id + '/promote-evidence', {
    method: 'POST', body: '{}', headers: { 'x-operator-token': 'test-operator-token' },
  });
}

test('conflict flow: Raka stores A, Maya stores B, third ticket picks B', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  const issue = { title: SSO_TITLE };

  // Raka solves it fresh with fix A and stores the resolution.
  const createdA = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ ...issue, agentId: 'raka', customer: 'Acme Corp', channel: 'chat', description: SSO_DESC_A }),
  });
  const resolvedA = await storeResolution(base, createdA.ticket, SSO_FIX_A, 'The identity provider posted the SAML response to the old callback URL.');
  const memoryA = 'sandbox:' + createdA.ticket.id;
  assert.equal(resolvedA.ticket.resolution.memoryId, null, 'sandbox resolution stays out of shared memory');
  assert.match(resolvedA.ticket.resolution.artifactHash, /^[a-f0-9]{64}$/);
  assert.ok(Array.isArray(resolvedA.ticket.resolution.issueTokens) && resolvedA.ticket.resolution.issueTokens.length > 0, 'resolution carries issueTokens');
  assert.equal(typeof resolvedA.ticket.resolution.issueFingerprint, 'string');
  assert.equal(resolvedA.ticket.resolution.issueFingerprint.length, 64);

  // Maya solves the same issue with a different fix B and stores it.
  const createdB = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ ...issue, agentId: 'maya', customer: 'Beta Ltd', channel: 'email', description: SSO_DESC_B }),
  });
  const resolvedB = await storeResolution(base, createdB.ticket, SSO_FIX_B, 'The callback mismatch cannot be fixed from our side quickly, so SSO is paused.');
  const memoryB = 'sandbox:' + createdB.ticket.id;
  assert.equal(resolvedB.ticket.resolution.memoryId, null);
  assert.notEqual(memoryB, memoryA);

  // A third ticket searches: the two fixes disagree, so one conflict
  // group appears with both memories, and the matches carry conflictId.
  const createdC = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ ...issue, agentId: 'maya', customer: 'Gamma Inc', channel: 'chat', description: SSO_DESC_A }),
  });
  const search = await api(base, '/api/tickets/' + createdC.ticket.id + '/search', { method: 'POST', body: '{}' });
  assert.equal(search.conflicts.length, 1, 'one conflict group, got ' + JSON.stringify(search.conflicts));
  const group = search.conflicts[0];
  assert.deepEqual(group.memberIds, [memoryA, memoryB].sort());
  assert.match(search.ticket.trace.find((s) => s.step === 'memory-search').detail, /conflict/);
  for (const memberId of group.memberIds) {
    const m = search.matches.find((x) => x.memoryId === memberId);
    assert.ok(m, 'member ' + memberId + ' is in the match list');
    assert.equal(m.conflictId, group.id);
  }

  // Picking B resolves the conflict: the trace records kept vs set
  // aside, and the draft uses B's fix.
  const resolved = await api(base, '/api/tickets/' + createdC.ticket.id + '/resolve-conflict', {
    method: 'POST',
    body: JSON.stringify({ conflictId: group.id, memoryId: memoryB }),
  });
  assert.equal(resolved.ticket.appliedMemoryId, memoryB);
  assert.match(resolved.ticket.draftReply, /Disable SAML SSO/);
  const step = resolved.ticket.trace.find((s) => s.step === 'conflict-resolved');
  assert.ok(step, 'trace records the conflict resolution');
  assert.match(step.detail, /kept/);
  assert.match(step.detail, /set aside/);
  assert.match(step.detail, /Maya/);
  assert.match(step.detail, /Raka/);
  assert.deepEqual(resolved.ticket.conflicts, []);
  // A re-search does not resurface the group: the choice was recorded
  // on this ticket's trace, and the group id is closed for this ticket.
  const research = await api(base, '/api/tickets/' + createdC.ticket.id + '/search', { method: 'POST', body: '{}' });
  assert.deepEqual(research.conflicts, [], 'decided groups stay closed on re-search');
});

test('relevance gate (mock flow): unrelated ticket hides the group, SSO ticket shows it', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);

  // Stage the disagreeing SSO pair, Raka fix A and Maya fix B.
  const createdA = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: SSO_TITLE, agentId: 'raka', customer: 'Acme Corp', channel: 'chat', description: SSO_DESC_A }),
  });
  const resolvedA = await storeResolution(base, createdA.ticket, SSO_FIX_A, 'The identity provider posted the SAML response to the old callback URL.', true);
  const memoryA = resolvedA.ticket.resolution.memoryId;
  const createdB = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: SSO_TITLE, agentId: 'maya', customer: 'Beta Ltd', channel: 'email', description: SSO_DESC_B }),
  });
  const resolvedB = await storeResolution(base, createdB.ticket, SSO_FIX_B, 'The callback mismatch cannot be fixed from our side quickly, so SSO is paused.', true);
  const memoryB = resolvedB.ticket.resolution.memoryId;

  // Stage an unrelated Safari resolution so the unrelated ticket has
  // a strong top match, like the live seed-01.
  const safariTitle = 'Checkout button does nothing on Safari';
  const safariDesc = 'Customers on Safari click the checkout button and nothing happens. No error shown. Works fine in Chrome and Firefox.';
  const createdS = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: safariTitle, agentId: 'raka', customer: 'Shop S', channel: 'chat', description: safariDesc }),
  });
  await storeResolution(base, createdS.ticket, 'Set SameSite=None; Secure on the session cookie and re-test checkout on Safari.', 'The session cookie was dropped on Safari.', true);

  // An unrelated Safari ticket: both SSO memories are in the top 5,
  // yet no conflict panel appears, because the gate (not absence) hid it.
  const createdU = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: safariTitle, agentId: 'maya', customer: 'Shop U', channel: 'email', description: safariDesc }),
  });
  const searchU = await api(base, '/api/tickets/' + createdU.ticket.id + '/search', { method: 'POST', body: '{}' });
  const ssoInMatches = searchU.matches.filter((m) => m.memoryId === memoryA || m.memoryId === memoryB);
  assert.equal(ssoInMatches.length, 2, 'both SSO memories must be in the matches for the gate to be the reason the panel hides');
  assert.ok(ssoInMatches.every((m) => m.score < conflicts.GROUP_MIN_BEST_SCORE),
    'SSO memories score below the gate on the unrelated ticket, got ' + JSON.stringify(ssoInMatches.map((m) => m.score)));
  assert.ok(searchU.matches[0].score >= 0.6, 'the unrelated ticket has a strong top match, got ' + searchU.matches[0].score);
  assert.deepEqual(searchU.conflicts, [], 'unrelated ticket must not show a conflict panel');
  assert.ok(!searchU.ticket.trace.find((s) => s.step === 'memory-search').detail.includes('conflict'),
    'the trace must not mention a conflict on the unrelated ticket');

  // The SSO ticket still surfaces the group.
  const createdC = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: SSO_TITLE, agentId: 'maya', customer: 'Gamma Inc', channel: 'chat', description: SSO_DESC_A }),
  });
  const searchC = await api(base, '/api/tickets/' + createdC.ticket.id + '/search', { method: 'POST', body: '{}' });
  assert.equal(searchC.conflicts.length, 1, 'SSO ticket must show one conflict group');
  assert.deepEqual(searchC.conflicts[0].memberIds, [memoryA, memoryB].sort());
  assert.ok(searchC.conflicts[0].bestScore >= conflicts.GROUP_MIN_BEST_SCORE);
});

test('dismiss flow: dismissed groups stay dismissed on re-search', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  const title = 'Refund confirmation shows the wrong order total';
  const descC = 'After a refund, the confirmation email shows the original order total instead of the refunded amount. Customers think the refund never happened.';
  const descD = 'The refund confirmation email still shows the full order total after a refund. Customers believe no refund was made.';
  const fixC = 'The email template reads the order total before the refund is applied. Changed it to read the refunded total after the refund posts.';
  const fixD = 'Stop sending the confirmation email from the order service and send it from the refund service instead, so the totals always match the refund.';

  const createdC = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title, agentId: 'raka', customer: 'Shop A', channel: 'email', description: descC }),
  });
  await storeResolution(base, createdC.ticket, fixC, 'Template reads the pre-refund total.');
  const createdD = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title, agentId: 'maya', customer: 'Shop B', channel: 'chat', description: descD }),
  });
  await storeResolution(base, createdD.ticket, fixD, 'The order service cannot see the refund, so the email must come from the refund service.');

  const createdE = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title, agentId: 'raka', customer: 'Shop C', channel: 'email', description: descC }),
  });
  const search = await api(base, '/api/tickets/' + createdE.ticket.id + '/search', { method: 'POST', body: '{}' });
  assert.equal(search.conflicts.length, 1);
  const groupId = search.conflicts[0].id;

  const dismissed = await api(base, '/api/tickets/' + createdE.ticket.id + '/dismiss-conflict', {
    method: 'POST',
    body: JSON.stringify({ conflictId: groupId }),
  });
  assert.deepEqual(dismissed.ticket.conflicts, []);
  const step = dismissed.ticket.trace.find((s) => s.step === 'conflict-dismissed');
  assert.ok(step, 'trace records the dismissal');
  assert.match(step.detail, /Not a conflict/);

  const research = await api(base, '/api/tickets/' + createdE.ticket.id + '/search', { method: 'POST', body: '{}' });
  assert.deepEqual(research.conflicts, [], 'dismissed groups do not resurface on re-search');
});

test('conflict endpoints reject bad input', async (t) => {
  const mock = await createMockMeko();
  const base = await startServer(t, mock);
  const created = await api(base, '/api/tickets', {
    method: 'POST',
    body: JSON.stringify({ title: 'Nothing here', agentId: 'raka', customer: 'X', channel: 'email', description: 'No matching memory exists for this.' }),
  });
  const id = created.ticket.id;
  // No search ran, so no conflict exists.
  await assert.rejects(
    api(base, '/api/tickets/' + id + '/resolve-conflict', { method: 'POST', body: JSON.stringify({ conflictId: 'cf-000000000000', memoryId: 'mem-x' }) }),
    /CONFLICT_NOT_FOUND/,
  );
  await assert.rejects(
    api(base, '/api/tickets/' + id + '/dismiss-conflict', { method: 'POST', body: JSON.stringify({ conflictId: 'cf-000000000000' }) }),
    /CONFLICT_NOT_FOUND/,
  );
});

test('conflict panel UI markers exist', () => {
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  assert.match(appJs, /resolve-conflict/);
  assert.match(appJs, /dismiss-conflict/);
  assert.match(appJs, /conflict-resolved/);
  assert.match(appJs, /conflict-dismissed/);
  assert.match(appJs, /Two stored fixes disagree/);
  assert.match(appJs, /Not a conflict/);
  assert.match(appJs, /Use this fix/);
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'styles.css'), 'utf8');
  assert.match(css, /\.conflict-panel/);
  assert.match(css, /\.conflict-option/);
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.match(html, /id="conflictsList"/);
});
