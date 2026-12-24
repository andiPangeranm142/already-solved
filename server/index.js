// already-solved: memory-first agentic support desk
// Thin Node server, no framework. Holds the Meko API key server-side and
// exposes REST endpoints to the static frontend. The frontend never sees
// the key. Run: MEKO_API_KEY=<key> npm start
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { createMekoClient, MekoError, isResolutionMemory } = require('./lib/meko');
const { createTicketStore } = require('./lib/ticket-store');
const { AGENTS, getAgent, resolveAgentId, isValidAgentId, storedByFromMetadata } = require('./lib/agents');
const { issueTokens, issueFingerprint, findConflicts, tokenize, dice } = require('./lib/conflicts');
const { buildLearningSignals, applyLearningToMatches, knowledgeMatchScore, summarizeLearning } = require('./lib/learning');
const { computeMetrics, computeComparison, estimateContextTokens, handleMinutesBetween, minutesSavedForTicket, BASELINE_HANDLE_MINUTES } = require('./lib/metrics');
const { checkRateLimit, getHeader } = require('./lib/rate-limit');
const { SEED_TICKETS, buildMemoryText } = require('./lib/seed-data');
const { buildDecisionPacket, parseDecisionPacket } = require('./lib/decision-packet');
const { sandboxContext, ticketScope, ownsSandboxTicket, sessionScope } = require('./lib/sandbox');
const { buildAgentResolution, modelConfig } = require('./lib/agent-resolver');
const BENCHMARK_SUMMARY = require('./lib/benchmark-summary.json');

// --- Config -----------------------------------------------------------------
// Load a local .env file when present (plain KEY=VALUE lines). The real key
// must come from the environment or this file; it is never committed.
(function loadDotEnv() {
  const envFile = path.join(__dirname, '..', '.env');
  if (process.env.MEKO_API_KEY) return;
  try {
    for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.+?)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch { /* no .env file; env vars only */ }
})();

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const meko = createMekoClient({
  apiKey: process.env.MEKO_API_KEY || '',
  endpoint: process.env.MEKO_ENDPOINT || undefined,
  datapackId: process.env.MEKO_DATAPACK_ID || null,
});
// The ticket store is created LAZILY, on first use inside a request:
// never at require time. On Netlify the Blobs context only exists after
// the adapter connects the event's context (siteID + token, no edge
// URL - see netlify/functions/api.js) for the current invocation;
// creating the store at require time runs before any invocation and
// always falls back to the per-instance file store (the 6 Dec 2026
// wiring bug: /api/health reported ticketStore "file" in production
// even though the Blobs code was deployed). Local dev and tests have
// no Blobs context, so they still get the file store; TICKET_STORE=blobs
// still fails loudly, now on first use instead of at require time.
let ticketStoreInstance = null;
function ticketStore() {
  if (!ticketStoreInstance) ticketStoreInstance = createTicketStore({ dataDir: DATA_DIR });
  return ticketStoreInstance;
}
const MEKO_CONFIGURED = Boolean(process.env.MEKO_API_KEY);

// --- Helpers ----------------------------------------------------------------

function newTicketId() {
  return 'tkt-' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
}

function nowIso() {
  return new Date().toISOString();
}

function traceStep(ticket, step, detail, mekoId) {
  ticket.trace = ticket.trace || [];
  ticket.trace.push({ step, at: nowIso(), detail: detail || '', mekoId: mekoId || null });
}

// Parse a stored resolution memory text back into its trace fields.
// The stored format is the one buildMemoryText produces:
//   RESOLVED: <title>
//   Customer: ... | Channel: ...
//   Symptoms: ... / Diagnosis: ... / Fix applied: ... / Verification: ... / Outcome: ...
function parseMemoryText(text) {
  const out = { title: '', customer: '', channel: '', symptoms: '', diagnosis: '', fix: '', verification: '', outcome: '' };
  if (!text) return out;
  const lines = String(text).split('\n');
  for (const line of lines) {
    const title = line.match(/^RESOLVED:\s*(.*)$/);
    if (title) { out.title = title[1].trim(); continue; }
    const meta = line.match(/^Customer:\s*(.*?)\s*\|\s*Channel:\s*(.*)$/);
    if (meta) { out.customer = meta[1].trim(); out.channel = meta[2].trim(); continue; }
    for (const key of ['symptoms', 'diagnosis', 'fix', 'verification', 'outcome']) {
      const label = key === 'fix' ? 'Fix applied' : key[0].toUpperCase() + key.slice(1);
      const m = line.match(new RegExp('^' + label + ':\\s*(.*)$'));
      if (m) { out[key] = m[1].trim(); break; }
    }
  }
  if (!out.title) out.title = String(text).split('\n')[0].slice(0, 120);
  return out;
}

function buildDraftReply(ticket, trace) {
  const lines = [];
  lines.push('Hi ' + ticket.customer + ',');
  lines.push('');
  if (ticket.appliedMemoryId) {
    lines.push('We have seen this one before, and the fix is on file. Here is what worked last time:');
  } else {
    lines.push('Here is the fix for this issue:');
  }
  lines.push('');
  lines.push(trace.fix || 'See the steps below.');
  if (trace.verification) {
    lines.push('');
    lines.push('We checked this by: ' + trace.verification);
  }
  lines.push('');
  lines.push('Let us know if this clears it up. If the problem looks different on your side, reply with what you see and we will dig in.');
  lines.push('');
  lines.push('- The support team');
  return lines.join('\n');
}

function publicTicket(ticket) {
  if (!ticket) return ticket;
  // Tickets stored before agents existed carry no agentId; they belong
  // to the default agent rather than to nobody.
  const copy = { ...ticket };
  if (!copy.agentId) copy.agentId = resolveAgentId(copy.agentId);
  copy.scope = ticketScope(copy);
  copy.readOnly = copy.scope === 'hosted';
  delete copy.sandboxOwnerHash;
  return copy;
}

function isOperator(req) {
  const sent = getHeader(req, 'x-operator-token');
  const expected = Buffer.from(String(OPERATOR_TOKEN || ''));
  const provided = Buffer.from(typeof sent === 'string' ? sent : '');
  return expected.length > 0 && provided.length === expected.length
    && crypto.timingSafeEqual(provided, expected);
}

async function getAccessibleTicket(id, context, req, write) {
  const ticket = await ticketStore().getTicket(id);
  if (!ticket) throw httpError(404, 'NOT_FOUND', 'No ticket with id ' + id + ' exists.', 'Go back to the queue and pick a ticket from the list.');
  if (ticketScope(ticket) === 'sandbox' && !ownsSandboxTicket(ticket, context) && !isOperator(req)) {
    // Another visitor's sandbox ticket is indistinguishable from a
    // missing ticket, so session ownership cannot be probed.
    throw httpError(404, 'NOT_FOUND', 'No ticket with id ' + id + ' exists.', 'Go back to the queue and pick a ticket from the list.');
  }
  if (write && ticketScope(ticket) === 'hosted' && !isOperator(req)) {
    throw httpError(403, 'HOSTED_EVIDENCE_READ_ONLY', 'Hosted evidence tickets are read-only in the public demo.', 'Open My sandbox to work your own ticket without changing the hosted proof.');
  }
  return ticket;
}

function scopedTickets(tickets, scope, context) {
  return tickets.filter((ticket) => {
    if (scope === 'sandbox') return ownsSandboxTicket(ticket, context);
    return ticketScope(ticket) === 'hosted';
  });
}

function scopedSessions(sessions, scope, context) {
  return sessions.filter((entry) => {
    if (scope === 'sandbox') return sessionScope(entry) === 'sandbox' && context && entry.sandboxOwnerHash === context.ownerHash;
    return sessionScope(entry) === 'hosted';
  });
}

async function storeDecisionPacket(ticket, resolution, scope, conversationId, sourcePacketHash) {
  const built = buildDecisionPacket({ ticket, resolution, scope, sourcePacketHash });
  const stored = await meko.putArtifact({
    filename: built.filename,
    content: built.content,
    contentType: built.contentType,
    conversationId,
  });
  return { ...stored, filename: built.filename };
}

function storedByForMatch(match, ticketAgentId) {
  const storedBy = storedByFromMetadata(match.metadata);
  return {
    storedByAgent: storedBy,
    crossAgent: Boolean(storedBy && storedBy.id !== ticketAgentId),
  };
}

function sendJson(res, status, body, extraHeaders) {
  const payload = JSON.stringify(body);
  // API responses are never cached: a shared cache must never serve one
  // visitor's ticket data to another.
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload), 'Cache-Control': 'no-store', ...(extraHeaders || {}) });
  res.end(payload);
}

function sendError(res, err) {
  if (err instanceof MekoError) {
    const status = err.code === 'MEKO_NOT_CONFIGURED' ? 503 : 502;
    return sendJson(res, status, { error: { code: err.code, message: err.message, recovery: err.recovery } });
  }
  if (err && err.status) {
    return sendJson(res, err.status, { error: { code: err.code || 'ERROR', message: err.message, recovery: err.recovery || '' } });
  }
  console.error('Unhandled error:', err);
  return sendJson(res, 500, { error: { code: 'INTERNAL', message: 'Something went wrong on the server.', recovery: 'Try again. If the problem repeats, restart the server.' } });
}

function httpError(status, code, message, recovery) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  err.recovery = recovery || '';
  return err;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > 1024 * 1024) {
        // Stop retaining bytes once over the limit, but keep draining
        // so the client receives the 413 instead of a dropped socket.
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      if (!tooLarge) chunks.push(buf);
    });
    req.on('end', () => {
      if (tooLarge) return reject(httpError(413, 'TOO_LARGE', 'Request body is too large.', 'Send a shorter description.'));
      const data = Buffer.concat(chunks).toString('utf8');
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); } catch { reject(httpError(400, 'BAD_JSON', 'Request body is not valid JSON.', 'Check the request and try again.')); }
    });
    req.on('error', reject);
  });
}

function assertPlainObject(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw httpError(400, 'BAD_BODY', 'Request body must be a JSON object.', 'Check the request and try again.');
  }
}

function optionalString(body, field, fallback) {
  const value = body[field];
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string') {
    throw httpError(400, 'BAD_FIELD', 'The ' + field + ' must be text.', 'Fill in the ' + field + ' field and try again.');
  }
  checkLength(value, field);
  return value.trim() || fallback;
}

function requireFields(body, fields) {
  assertPlainObject(body);
  for (const field of fields) {
    if (typeof body[field] !== 'string' || !body[field].trim()) {
      throw httpError(400, 'MISSING_FIELD', 'Add a ' + field + ' before continuing.', 'Fill in the ' + field + ' field and try again.');
    }
  }
}

// Server-side length caps: oversized fields are rejected, never stored.
// The frontend also limits its inputs, but the server is the check that
// counts.
const FIELD_LIMITS = { title: 200, description: 5000, fix: 5000, diagnosis: 5000, verification: 5000, draft: 10000, customer: 200, channel: 50, outcome: 500, text: 20000 };
function checkLength(value, field) {
  const max = FIELD_LIMITS[field];
  if (typeof value === 'string' && value.length > max) {
    throw httpError(400, 'TOO_LONG', 'The ' + field + ' is too long (max ' + max + ' characters).', 'Shorten the ' + field + ' and try again.');
  }
}

// Promote, memory correction, and the conversation list are
// operator-only. Promote cannot be undone in Meko, and correction
// rewrites a stored resolution for every visitor, so neither belongs
// on the public demo surface. The token comes from the environment
// (OPERATOR_TOKEN, or MEKO_OPERATOR_TOKEN); these endpoints stay
// closed when no token is configured. An operator sends the token as
// the x-operator-token header.
const OPERATOR_TOKEN = process.env.OPERATOR_TOKEN || process.env.MEKO_OPERATOR_TOKEN || '';
function requireOperator(req, action) {
  if (!isOperator(req)) {
    throw httpError(403, 'OPERATOR_ONLY', (action || 'This action') + ' needs the operator token.', 'Send the operator token as the x-operator-token header.');
  }
}

// One in-flight external-effect action per ticket in this process, so a
// double click or a retried request cannot store two resolutions or
// send two conversation turns for the same ticket. Cross-instance
// atomicity is not available; the session log is also keyed by ticket.
const ticketActionsInFlight = new Set();
async function withTicketAction(ticketId, action, fn) {
  const key = action + ':' + ticketId;
  if (ticketActionsInFlight.has(key)) {
    throw httpError(409, 'IN_PROGRESS', 'That action is already running for this ticket.', 'Wait a moment, then reload the ticket.');
  }
  ticketActionsInFlight.add(key);
  try { return await fn(); } finally { ticketActionsInFlight.delete(key); }
}

// Make sure the ticket has a Meko conversation (trace nesting). Creates one
// on demand when a previous attempt failed or the ticket predates it.
async function ensureConversation(ticket) {
  if (ticketScope(ticket) === 'sandbox') return housekeepingConversation();
  if (ticket.conversationId) return ticket.conversationId;
  const conv = await meko.createConversation('Ticket: ' + ticket.title, { ticketId: ticket.id });
  ticket.conversationId = conv.id;
  await ticketStore().saveTicket(ticket);
  return conv.id;
}

// One shared housekeeping conversation per server run, used only for
// trace nesting on list/metrics calls so they do not create a new
// conversation on every request.
let housekeepingConversationId = null;
async function housekeepingConversation() {
  if (housekeepingConversationId) return housekeepingConversationId;
  const conv = await meko.createConversation('already-solved desk', { purpose: 'housekeeping' });
  housekeepingConversationId = conv.id;
  return conv.id;
}

// --- Memories list cache (F5) ----------------------------------------------
// The enriched memories list is slow (~4-7s live) because Meko answers
// each per-row get_by_id call slowly; parallelising further does not help.
// On a serverless host the function itself is capped at 10s, so a slow
// Meko call on a cold instance used to end in a 502. Three defences:
//   1. A long TTL (10 min). The list only changes through this app
//      (resolve / promote / correct / seed), and every one of those
//      calls invalidateMemoriesCache(), so a cached list is fresh unless
//      a memory was changed outside the app. 10 minutes bounds that
//      out-of-band staleness; the 12 demo seeds never change.
//   2. Stale-while-revalidate: a stale-but-present list is served
//      immediately while a background refresh updates the cache. (On
//      serverless the background refresh is best-effort: if the runtime
//      freezes the instance, the next request retries it.)
//   3. A hard fetch timeout (8.5s, inside the 10s function cap). A cold
//      request that times out gets a fast 503 JSON the UI already
//      renders with a Try again button, never a 502. If a stale list
//      exists, the timeout serves that instead (flagged stale: true).
//   Refresh / ?refresh=1 still forces a live read; on a timeout it
//   falls back to the stale list when one exists, else the 503.
//   TTL and timeout are env-overridable for tests (MEMORIES_CACHE_TTL_MS,
//   MEMORIES_FETCH_TIMEOUT_MS); the defaults are the production values.
const MEMORIES_CACHE_TTL_MS = Number(process.env.MEMORIES_CACHE_TTL_MS || 10 * 60 * 1000);
const MEMORIES_FETCH_TIMEOUT_MS = Number(process.env.MEMORIES_FETCH_TIMEOUT_MS || 8500);
let memoriesCache = { at: 0, body: null };
let memoriesCacheGen = 0;
let memoriesRefreshInFlight = null;
function invalidateMemoriesCache() {
  memoriesCache = { at: 0, body: null };
  memoriesCacheGen++;
}
// One shared in-flight fetch: concurrent requests never stack duplicate
// Meko calls. A refresh that started before a mutation does not
// overwrite the invalidation (generation guard).
function refreshMemoriesCache() {
  if (memoriesRefreshInFlight) return memoriesRefreshInFlight;
  const gen = memoriesCacheGen;
  let promise;
  promise = fetchMemoriesList()
    .then((body) => {
      if (gen === memoriesCacheGen) memoriesCache = { at: Date.now(), body };
      return body;
    })
    .finally(() => { if (memoriesRefreshInFlight === promise) memoriesRefreshInFlight = null; });
  memoriesRefreshInFlight = promise;
  return promise;
}
function withFetchTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('MEMORIES_FETCH_TIMEOUT')), MEMORIES_FETCH_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout])
    .catch((err) => {
      // Let the next request start a genuinely new fetch instead of
      // waiting on a timed-out one. The generation guard still stops
      // the old fetch from overwriting a newer cache entry.
      if (err && err.message === 'MEMORIES_FETCH_TIMEOUT' && memoriesRefreshInFlight === promise) {
        memoriesRefreshInFlight = null;
        memoriesCacheGen++;
      }
      throw err;
    })
    .finally(() => clearTimeout(timer));
}
function withMemoriesMeta(body, stale, at) {
  return { ...body, cachedAt: new Date(at).toISOString(), stale };
}

// --- Route handlers ---------------------------------------------------------

async function handleHealth() {
  const health = { status: 'ok', mekoConfigured: MEKO_CONFIGURED, meko: 'not-configured', datapack: null, ticketStore: ticketStore().backend };
  if (!MEKO_CONFIGURED) return health;
  try {
    const conversationId = await housekeepingConversation();
    const describe = await Promise.race([
      meko.describeDatapack(true, conversationId),
      new Promise((_, reject) => setTimeout(() => reject(new Error('datapack check timed out')), 10000)),
    ]);
    health.meko = 'connected';
    health.datapack = describe?.datapack_name || describe?.datapack_id || null;
    health.memoryCount = typeof describe?.memory_count === 'number' ? describe.memory_count : null;
  } catch (err) {
    health.meko = 'unreachable';
    health.mekoError = err instanceof MekoError ? err.message : String(err.message || err);
    health.mekoRecovery = err instanceof MekoError
      ? err.recovery
      : 'Check your connection and your Meko key, then try again.';
  }
  return health;
}

async function handleListAgents() {
  return { agents: AGENTS };
}

async function handleListTickets(agentId, scope, context) {
  const wantedScope = scope === 'sandbox' ? 'sandbox' : 'hosted';
  if (wantedScope === 'sandbox' && !context) {
    throw httpError(400, 'SANDBOX_SESSION_REQUIRED', 'A sandbox session is required to list sandbox tickets.', 'Reload the demo so your browser can start a sandbox session.');
  }
  const tickets = scopedTickets(await ticketStore().listTickets(), wantedScope, context)
    .slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // An unknown ?agent= value is ignored (full queue) rather than silently
  // mapped to one agent's queue.
  const filtered = agentId && isValidAgentId(agentId) ? tickets.filter((t) => resolveAgentId(t.agentId) === agentId) : tickets;
  return { tickets: filtered.map(publicTicket), scope: wantedScope };
}

async function handleCreateTicket(body, context, req) {
  requireFields(body, ['title', 'description']);
  checkLength(body.title, 'title');
  checkLength(body.description, 'description');
  assertPlainObject(body);
  const agent = getAgent(resolveAgentId(typeof body.agentId === 'string' ? body.agentId : undefined));
  const wantsHosted = body.scope === 'hosted';
  if (wantsHosted && !isOperator(req)) {
    throw httpError(403, 'OPERATOR_ONLY', 'Creating a hosted evidence ticket needs the operator token.', 'Work in My sandbox, or ask the operator to promote a verified sandbox resolution to hosted evidence.');
  }
  if (!wantsHosted && !context) {
    throw httpError(400, 'SANDBOX_SESSION_REQUIRED', 'A sandbox session is required to create a ticket.', 'Reload the demo so your browser can start a sandbox session.');
  }
  const ticket = {
    id: newTicketId(),
    scope: wantsHosted ? 'hosted' : 'sandbox',
    sandboxOwnerHash: wantsHosted ? null : context.ownerHash,
    agentId: agent.id,
    title: body.title.trim(),
    customer: optionalString(body, 'customer', 'Unknown customer'),
    channel: optionalString(body, 'channel', 'email'),
    description: body.description.trim(),
    status: 'open',
    demo: false,
    createdAt: nowIso(),
    workStartedAt: nowIso(),
    conversationId: null,
    matches: [],
    appliedMemoryId: null,
    draftReply: null,
    replySent: false,
    replySentAt: null,
    resolution: null,
    promoted: false,
    trace: [],
  };
  traceStep(ticket, 'intake', 'Ticket opened by ' + agent.name + ': ' + ticket.title + ' (' + ticket.channel + ', ' + ticket.customer + ').');
  if (ticket.scope === 'sandbox') {
    traceStep(ticket, 'sandbox', 'Opened in your sandbox session. Hosted evidence, hosted metrics, and shared memory stay unchanged until an operator promotes a verified resolution.');
  } else {
    try {
      const conv = await meko.createConversation('Ticket: ' + ticket.title, { ticketId: ticket.id, agentId: agent.id });
      ticket.conversationId = conv.id;
      traceStep(ticket, 'conversation', 'Trace conversation opened in Meko.', conv.id);
    } catch (err) {
      traceStep(ticket, 'conversation-failed', 'Meko conversation could not be opened: ' + err.message + ' Search will retry when run.');
    }
  }
  await ticketStore().saveTicket(ticket);
  return { ticket: publicTicket(ticket) };
}

async function handleGetTicket(id, context, req) {
  return { ticket: publicTicket(await getAccessibleTicket(id, context, req, false)) };
}

function matchFromMemory(memory, ticket, source, score) {
  const trace = memory.trace || parseMemoryText(memory.text);
  const attribution = storedByForMatch(memory, resolveAgentId(ticket.agentId));
  return {
    memoryId: memory.id,
    score,
    rawSimilarityScore: memory.rawSimilarityScore,
    scoreSource: source === 'knowledge' ? 'knowledge-text' : 'meko-memory-search',
    source,
    promoted: source === 'knowledge' || Boolean(memory.promoted),
    title: trace.title || 'Stored resolution',
    text: memory.text,
    trace,
    metadata: memory.metadata || {},
    storedByAgent: attribution.storedByAgent,
    crossAgent: attribution.crossAgent,
    createdAt: memory.createdAt,
    artifactHash: (memory.metadata && memory.metadata.artifactHash) || null,
    verifiedFix: true,
    canApply: true,
  };
}

// Promoted resolutions leave memory_search and become shared knowledge.
// Read them back through the memories list, score the issue text
// locally, and merge only clear matches. A failed knowledge read never
// blocks the main memory search; the trace says it was unavailable.
async function knowledgeMatches(ticket, query, existingIds) {
  try {
    const list = await handleListMemories(false);
    return (list.memories || [])
      .filter((memory) => memory.promoted && !existingIds.has(memory.id))
      .map((memory) => ({ memory, score: knowledgeMatchScore(query, memory) }))
      .filter((entry) => entry.score >= 0.18)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((entry) => matchFromMemory(entry.memory, ticket, 'knowledge', entry.score));
  } catch {
    return null;
  }
}

function sandboxMatchFromTicket(source, current, score) {
  const resolution = source.resolution || {};
  const trace = {
    title: source.title,
    customer: source.customer,
    channel: source.channel,
    symptoms: source.description,
    diagnosis: resolution.diagnosis || '',
    fix: resolution.fix || '',
    verification: resolution.verification || '',
    outcome: resolution.outcome || '',
  };
  const tokens = issueTokens(source.title, source.description);
  return {
    memoryId: 'sandbox:' + source.id,
    score,
    rawSimilarityScore: null,
    scoreSource: 'sandbox-text',
    source: 'sandbox',
    promoted: false,
    title: source.title,
    text: buildMemoryText({ title: source.title, customer: source.customer, channel: source.channel, symptoms: source.description, diagnosis: trace.diagnosis, fix: trace.fix, verification: trace.verification, outcome: trace.outcome }),
    trace,
    metadata: { kind: 'resolution', scope: 'sandbox', agentId: source.agentId, agentName: agentNameFor(source.agentId), issueTokens: tokens, issueFingerprint: issueFingerprint(tokens), artifactHash: resolution.artifactHash || null },
    storedByAgent: { id: source.agentId, name: agentNameFor(source.agentId) },
    crossAgent: resolveAgentId(source.agentId) !== resolveAgentId(current.agentId),
    createdAt: resolution.resolvedAt || source.createdAt,
    artifactHash: resolution.artifactHash || null,
    verifiedFix: true,
    canApply: true,
  };
}

function agentNameFor(agentId) {
  return getAgent(resolveAgentId(agentId)).name;
}

async function sandboxMatches(ticket, query, context) {
  if (ticketScope(ticket) !== 'sandbox' || !context) return [];
  const own = scopedTickets(await ticketStore().listTickets(), 'sandbox', context)
    .filter((entry) => entry.id !== ticket.id && entry.status === 'resolved' && entry.resolution && entry.resolution.fix && (!entry.approval || entry.approval.status === 'approved'));
  return own
    .map((entry) => {
      const trace = { title: entry.title, symptoms: entry.description };
      return { entry, score: knowledgeMatchScore(query, { trace }) };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((entry) => sandboxMatchFromTicket(entry.entry, ticket, entry.score));
}

function matchFromKnowledgeDoc(hit) {
  return {
    memoryId: 'knowledge:' + (hit.id || hit.title),
    score: hit.score,
    rawSimilarityScore: null,
    scoreSource: 'meko-knowledgebase-search',
    source: 'knowledge-doc',
    promoted: false,
    verifiedFix: false,
    canApply: false,
    title: hit.title,
    text: hit.text,
    trace: { title: hit.title, symptoms: '', diagnosis: '', fix: '', verification: '', outcome: '' },
    metadata: hit.metadata || {},
    storedByAgent: null,
    crossAgent: false,
    createdAt: hit.createdAt,
    artifactHash: null,
  };
}

function matchFromConversationHit(hit) {
  return {
    memoryId: 'conversation:' + (hit.id || hit.title),
    score: hit.score,
    rawSimilarityScore: null,
    scoreSource: 'meko-context-search',
    source: 'conversation',
    promoted: false,
    verifiedFix: false,
    canApply: false,
    title: hit.title,
    text: hit.text,
    trace: { title: hit.title, symptoms: '', diagnosis: '', fix: '', verification: '', outcome: '' },
    metadata: hit.metadata || {},
    storedByAgent: null,
    crossAgent: false,
    createdAt: hit.createdAt,
    artifactHash: null,
  };
}

async function handleSearchTicket(id, context, req) {
  const ticket = await getAccessibleTicket(id, context, req, true);
  if (ticket.status === 'resolved') {
    throw httpError(400, 'ALREADY_RESOLVED', 'This ticket is already resolved.', 'Open a new ticket for a new issue.');
  }
  const conversationId = await ensureConversation(ticket);
  const query = ticket.title + '. ' + ticket.description;
  // One context_search across memory, product knowledge, and past
  // conversations, with labelled buckets. Older deployments and local
  // mocks without context_search fall back to memory_search plus
  // knowledgebase_search, so the judge path never depends on one tool.
  let memoryRows = [];
  let knowledgeDocMatches = [];
  let conversationMatches = [];
  let searchMode = 'context_search';
  let knowledgeUnavailable = false;
  try {
    const contextResult = await meko.contextSearch({ query, conversationId, limit: 20 });
    memoryRows = contextResult.memory;
    knowledgeDocMatches = contextResult.knowledge.map(matchFromKnowledgeDoc);
    conversationMatches = contextResult.conversations.map(matchFromConversationHit);
  } catch (contextErr) {
    searchMode = 'memory_search+knowledgebase_search';
    const { results } = await meko.searchMemory({ query, conversationId, limit: 20 });
    memoryRows = results;
    try {
      const kb = await meko.searchKnowledge({ query, conversationId, limit: 8 });
      knowledgeDocMatches = kb.results.map(matchFromKnowledgeDoc);
    } catch {
      knowledgeUnavailable = true;
    }
  }
  const resolutions = memoryRows.filter(isResolutionMemory).slice(0, 10);
  const memoryMatches = resolutions.map((m) => matchFromMemory(m, ticket, 'memory', m.score));
  const knowledge = await knowledgeMatches(
    ticket,
    query,
    new Set(memoryMatches.map((match) => match.memoryId)),
  );
  const ownSandboxMatches = await sandboxMatches(ticket, query, context);
  const allTickets = await ticketStore().listTickets();
  const allSessions = await ticketStore().readSessions();
  const signals = buildLearningSignals({
    tickets: [...scopedTickets(allTickets, 'hosted', null), ...scopedTickets(allTickets, 'sandbox', context)],
    sessions: [...scopedSessions(allSessions, 'hosted', null), ...scopedSessions(allSessions, 'sandbox', context)],
  });
  const fixMatches = applyLearningToMatches(
    [...memoryMatches, ...(knowledge || []), ...ownSandboxMatches],
    signals,
  );
  const contextMatches = [...knowledgeDocMatches, ...conversationMatches]
    .filter((m) => typeof m.score !== 'number' || m.score > 0)
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 3)
    .map((m) => ({ ...m, rankScore: m.score, learning: { provenReuse: 0, conflictKept: 0, conflictSetAside: 0, conflictDismissed: 0, corrections: 0, adjustment: 0 } }));
  // Verified fixes lead. Product knowledge and conversations follow as
  // reading context and can never be applied as a fix.
  ticket.matches = [...fixMatches.slice(0, 5), ...contextMatches];
  const top = fixMatches[0] || null;
  const crossAgentTop = top && top.crossAgent ? top : null;
  const closed = new Set(ticket.closedConflicts || []);
  ticket.conflicts = findConflicts(fixMatches.slice(0, 5)).filter((g) => !closed.has(g.id));
  const conflictByMemory = new Map();
  for (const group of ticket.conflicts) {
    for (const memberId of group.memberIds) conflictByMemory.set(memberId, group.id);
  }
  for (const match of ticket.matches) match.conflictId = conflictByMemory.get(match.memoryId) || null;
  ticket.searchMetrics = {
    mode: searchMode,
    queryContextTokens: estimateContextTokens(query),
    retrievedContextTokens: ticket.matches.reduce((sum, m) => sum + estimateContextTokens(m.text), 0),
    method: 'Estimated from retrieved text at four characters per token. Model usage is reported only when a configured model actually runs.',
    sources: {
      memory: memoryMatches.length,
      sharedKnowledgeFixes: (knowledge || []).length,
      sandbox: ownSandboxMatches.length,
      productKnowledge: knowledgeDocMatches.length,
      conversations: conversationMatches.length,
    },
    topScore: top && typeof top.score === 'number' ? top.score : null,
    searchedAt: nowIso(),
  };
  const conflictNote = ticket.conflicts.length > 0
    ? ' Two stored fixes disagree on this issue (' + ticket.conflicts.length + ' conflict' + (ticket.conflicts.length === 1 ? '' : 's') + '); pick the fix that stands before applying one.'
    : '';
  const knowledgeNote = knowledgeUnavailable
    ? ' Product knowledge search was unavailable for this search.'
    : knowledgeDocMatches.length > 0
      ? ' ' + knowledgeDocMatches.length + ' product knowledge passage' + (knowledgeDocMatches.length === 1 ? '' : 's') + ' shown as reading context, not as a verified fix.'
      : '';
  const promotedNote = knowledge && knowledge.length > 0
    ? ' ' + knowledge.length + ' promoted knowledge fix' + (knowledge.length === 1 ? '' : 'es') + ' read back into the results.'
    : '';
  const learningNote = top && top.learning && top.learning.adjustment !== 0
    ? ' Ranking includes a measured learning adjustment of ' + (top.learning.adjustment > 0 ? '+' : '') + top.learning.adjustment.toFixed(2) + ' from proven reuse and conflict decisions.'
    : '';
  traceStep(
    ticket,
    'memory-search',
    !top
      ? 'Context search ran across memory, product knowledge, and past conversations. No verified past fix matches this ticket.' + knowledgeNote
      : 'Context search found ' + fixMatches.length + ' verified past fix' + (fixMatches.length === 1 ? '' : 'es') + '. Best match: "' + top.title + '" (relevance ' + (top.score === null ? 'n/a' : top.score.toFixed(2)) + ')' + (crossAgentTop ? ', stored by ' + crossAgentTop.storedByAgent.name + ': reuse across agents.' : '.') + promotedNote + knowledgeNote + learningNote + conflictNote + ' Retrieved context is about ' + ticket.searchMetrics.retrievedContextTokens + ' estimated tokens.',
    conversationId,
  );
  await ticketStore().saveTicket(ticket);
  return { ticket: publicTicket(ticket), matches: ticket.matches, conflicts: ticket.conflicts, searchMetrics: ticket.searchMetrics };
}

// Shared by apply and conflict resolution: put a stored fix on the
// ticket, build the draft from it, and record the steps. Does not save
// the ticket; callers save after adding their own step.
function applyMemoryToTicket(ticket, memory, score, match) {
  const trace = parseMemoryText(memory.text);
  ticket.appliedMemoryScore = typeof score === 'number' ? score : null;
  ticket.appliedMemoryRankScore = match && typeof match.rankScore === 'number' ? match.rankScore : null;
  ticket.appliedMemorySource = match && match.source ? match.source : 'memory';
  ticket.appliedMemoryLearning = match && match.learning ? match.learning : null;
  const attribution = storedByForMatch(memory, resolveAgentId(ticket.agentId));
  ticket.appliedMemoryId = memory.id;
  ticket.appliedMemoryStoredBy = attribution.storedByAgent;
  ticket.draftReply = buildDraftReply(ticket, trace);
  traceStep(ticket, 'fix-applied', 'Applied the stored fix from "' + (trace.title || memory.id) + '". The draft reply is ready to edit.', memory.id);
  if (attribution.crossAgent) {
    traceStep(ticket, 'cross-agent-reuse', 'Cross-agent reuse: this fix was stored by ' + attribution.storedByAgent.name + ' and is now solving ' + getAgent(resolveAgentId(ticket.agentId)).name + '’s ticket. One shared datapack, both agents.', memory.id);
  }
  return { trace, attribution };
}

async function handleApply(id, body, context, req) {
  const ticket = await getAccessibleTicket(id, context, req, true);
  if (ticket.status === 'resolved') throw httpError(400, 'ALREADY_RESOLVED', 'This ticket is already resolved.', 'Open a new ticket for a new issue.');
  if (!body || typeof body.memoryId !== 'string' || !body.memoryId) {
    throw httpError(400, 'MISSING_FIELD', 'Pick a memory to apply.', 'Run the memory search first, then pick a match.');
  }
  const match = (ticket.matches || []).find((m) => m.memoryId === body.memoryId);
  if (!match) {
    throw httpError(400, 'NOT_A_MATCH', 'That memory is not in this ticket\'s latest search results.', 'Run the memory search, then pick one of the matches shown.');
  }
  if (match.canApply === false || match.verifiedFix === false) {
    throw httpError(400, 'NOT_A_VERIFIED_FIX', 'Product knowledge and past conversations are reading context, not a verified fix.', 'Use the passage to guide a fresh solve, or apply a verified past fix.');
  }
  const isWeak = match.score === null || typeof match.score !== 'number' || match.score < 0.5;
  if (isWeak && body.weakOverride !== true) {
    throw httpError(400, 'WEAK_MATCH_OVERRIDE_REQUIRED', 'That match is below the 0.50 confidence gate.', 'Read it first. Apply it only through the explicit weak match override if the symptoms truly match, or solve the ticket fresh.');
  }
  let memory;
  if (match.source === 'sandbox') {
    const source = await getAccessibleTicket(body.memoryId.slice('sandbox:'.length), context, req, false);
    if (!source.resolution || !source.resolution.fix) {
      throw httpError(400, 'NO_FIX', 'That sandbox resolution holds no stored fix to apply.', 'Pick a match with a stored fix, or solve the ticket fresh.');
    }
    memory = { id: body.memoryId, text: match.text, metadata: match.metadata };
  } else {
    const conversationId = await ensureConversation(ticket);
    memory = await meko.getMemory(body.memoryId, conversationId);
    if (!memory || !memory.id) {
      throw httpError(404, 'MEMORY_NOT_FOUND', 'Meko could not read that memory. It may have been deleted.', 'Run the memory search again and pick a match from the fresh results.');
    }
    if (!parseMemoryText(memory.text).fix) {
      throw httpError(400, 'NO_FIX', 'That memory holds no stored fix to apply.', 'Pick a match with a stored fix, or solve the ticket fresh.');
    }
  }
  applyMemoryToTicket(ticket, memory, match.score, match);
  if (isWeak) {
    traceStep(ticket, 'weak-match-override', 'Weak match override confirmed by the agent at relevance ' + (typeof match.score === 'number' ? match.score.toFixed(2) : 'n/a') + ', below the 0.50 confidence gate.', memory.id);
  }
  await ticketStore().saveTicket(ticket);
  return { ticket: publicTicket(ticket) };
}

function findTicketConflict(ticket, conflictId) {
  const groups = ticket.conflicts || [];
  return groups.find((g) => g.id === conflictId) || null;
}

// Resolve a conflict group by picking one fix: the draft uses the
// chosen fix, and the trace records which memory was kept and which
// were set aside. The set-aside memories stay in the match list; only
// the group is closed.
async function handleResolveConflict(id, body, context, req) {
  const ticket = await getAccessibleTicket(id, context, req, true);
  if (ticket.status === 'resolved') throw httpError(400, 'ALREADY_RESOLVED', 'This ticket is already resolved.', 'Open a new ticket for a new issue.');
  if (!body || typeof body.conflictId !== 'string' || !body.conflictId) {
    throw httpError(400, 'MISSING_FIELD', 'Pick a conflict to resolve.', 'Run the memory search first, then pick a fix from the conflict panel.');
  }
  if (!body || typeof body.memoryId !== 'string' || !body.memoryId) {
    throw httpError(400, 'MISSING_FIELD', 'Pick a fix to keep.', 'Choose one of the disagreeing fixes in the conflict panel.');
  }
  const group = findTicketConflict(ticket, body.conflictId);
  if (!group) throw httpError(404, 'CONFLICT_NOT_FOUND', 'No open conflict with that id on this ticket.', 'Run the memory search again; the conflict list is rebuilt by each search.');
  if (!group.memberIds.includes(body.memoryId)) {
    throw httpError(400, 'NOT_A_MEMBER', 'That memory is not part of this conflict.', 'Pick one of the fixes shown in the conflict panel.');
  }
  const match = (ticket.matches || []).find((m) => m.memoryId === body.memoryId);
  let memory;
  if (match && match.source === 'sandbox') {
    const source = await getAccessibleTicket(body.memoryId.slice('sandbox:'.length), context, req, false);
    memory = { id: body.memoryId, text: match.text, metadata: match.metadata, resolution: source.resolution };
  } else {
    const conversationId = await ensureConversation(ticket);
    memory = await meko.getMemory(body.memoryId, conversationId);
    if (!memory || !memory.id) {
      throw httpError(404, 'MEMORY_NOT_FOUND', 'Meko could not read that memory. It may have been deleted.', 'Run the memory search again and pick a fix from the fresh results.');
    }
  }
  const member = group.members.find((m) => m.memoryId === body.memoryId);
  const { trace, attribution } = applyMemoryToTicket(ticket, memory, member ? member.score : null, match);
  const rejected = group.members.filter((m) => m.memoryId !== body.memoryId);
  const chosenBy = attribution.storedByAgent ? ' (stored by ' + attribution.storedByAgent.name + ')' : '';
  traceStep(
    ticket,
    'conflict-resolved',
    'Conflict resolved: kept "' + (trace.title || memory.id) + '"' + chosenBy + ' and set aside ' + rejected.map((m) => '"' + m.title + '"' + (m.storedByAgent ? ' (stored by ' + m.storedByAgent.name + ')' : '')).join(', ') + '. The draft uses the kept fix.',
    memory.id,
  );
  ticket.conflictDecisions = [...(ticket.conflictDecisions || []), {
    type: 'resolved',
    conflictId: group.id,
    keptMemoryId: body.memoryId,
    setAsideMemoryIds: rejected.map((m) => m.memoryId),
    decidedAt: nowIso(),
    decidedByAgentId: resolveAgentId(ticket.agentId),
  }];
  ticket.conflicts = (ticket.conflicts || []).filter((g) => g.id !== group.id);
  ticket.closedConflicts = [...(ticket.closedConflicts || []), group.id];
  await ticketStore().saveTicket(ticket);
  return { ticket: publicTicket(ticket), conflicts: ticket.conflicts };
}

// Dismiss a conflict group as not a real disagreement. The group is
// remembered on the ticket so a later search does not surface it again;
// the memories themselves are untouched.
async function handleDismissConflict(id, body, context, req) {
  const ticket = await getAccessibleTicket(id, context, req, true);
  if (ticket.status === 'resolved') throw httpError(400, 'ALREADY_RESOLVED', 'This ticket is already resolved.', 'Open a new ticket for a new issue.');
  if (!body || typeof body.conflictId !== 'string' || !body.conflictId) {
    throw httpError(400, 'MISSING_FIELD', 'Pick a conflict to dismiss.', 'Run the memory search first, then dismiss the group in the conflict panel.');
  }
  const group = findTicketConflict(ticket, body.conflictId);
  if (!group) throw httpError(404, 'CONFLICT_NOT_FOUND', 'No open conflict with that id on this ticket.', 'Run the memory search again; the conflict list is rebuilt by each search.');
  traceStep(
    ticket,
    'conflict-dismissed',
    'Not a conflict: ' + group.members.map((m) => '"' + m.title + '"' + (m.storedByAgent ? ' (stored by ' + m.storedByAgent.name + ')' : '')).join(' and ') + ' address different issues after all. The group will not be shown again on this ticket.',
    null,
  );
  ticket.conflictDecisions = [...(ticket.conflictDecisions || []), {
    type: 'dismissed',
    conflictId: group.id,
    memberMemoryIds: group.memberIds,
    decidedAt: nowIso(),
    decidedByAgentId: resolveAgentId(ticket.agentId),
  }];
  ticket.closedConflicts = [...(ticket.closedConflicts || []), group.id];
  ticket.conflicts = (ticket.conflicts || []).filter((g) => g.id !== group.id);
  await ticketStore().saveTicket(ticket);
  return { ticket: publicTicket(ticket), conflicts: ticket.conflicts };
}

async function handleDraft(id, body, context, req) {
  const ticket = await getAccessibleTicket(id, context, req, true);
  if (ticket.status === 'resolved') throw httpError(400, 'ALREADY_RESOLVED', 'This ticket is already resolved.', 'Open a new ticket for a new issue.');
  requireFields(body, ['text']);
  checkLength(body.text, 'draft');
  ticket.draftReply = body.text;
  traceStep(ticket, 'draft-edited', 'The agent edited the draft reply.');
  await ticketStore().saveTicket(ticket);
  return { ticket: publicTicket(ticket) };
}

async function handleSendReply(id, context, req) {
  const ticket = await getAccessibleTicket(id, context, req, true);
  if (ticket.status === 'resolved') throw httpError(400, 'ALREADY_RESOLVED', 'This ticket is already resolved.', 'Open a new ticket for a new issue.');
  if (!ticket.draftReply || !ticket.draftReply.trim()) {
    throw httpError(400, 'NO_DRAFT', 'There is no draft reply to send yet.', 'Apply a past fix or write a reply first.');
  }
  ticket.replySent = true;
  ticket.replySentAt = nowIso();
  if (ticketScope(ticket) === 'sandbox') {
    traceStep(ticket, 'reply-sent', 'Reply sent to ' + ticket.customer + ' inside your sandbox session. It is kept on this ticket and in its decision packet, not written to hosted evidence.');
  } else {
    const conversationId = await ensureConversation(ticket);
    const reasoning = ticket.appliedMemoryId
      ? 'Applied the stored fix from memory ' + ticket.appliedMemoryId + ' and adapted it to this ticket.'
      : 'Solved fresh: no stored fix matched this ticket.';
    await meko.addMessage(conversationId, {
      input: ticket.title + '. ' + ticket.description,
      output: ticket.draftReply,
      reasoning,
      metadata: { ticketId: ticket.id, agentId: resolveAgentId(ticket.agentId), fromMemory: Boolean(ticket.appliedMemoryId) },
    });
    traceStep(ticket, 'reply-sent', 'Reply sent to ' + ticket.customer + ' and logged to the Meko conversation.', conversationId);
  }
  await ticketStore().saveTicket(ticket);
  return { ticket: publicTicket(ticket) };
}

function appliedFixText(ticket) {
  const match = (ticket.matches || []).find((m) => m.memoryId === ticket.appliedMemoryId);
  return match && match.trace ? match.trace.fix || '' : '';
}

function consistencyFor(ticket, fix) {
  const applied = appliedFixText(ticket);
  if (!applied || !fix) return null;
  return Math.round(dice(tokenize(applied), tokenize(fix)) * 100) / 100;
}

async function finalizeApprovedResolution(ticket, context) {
  const scope = ticketScope(ticket);
  const resolution = ticket.resolution;
  const conversationId = await ensureConversation(ticket);
  const packet = await storeDecisionPacket(ticket, resolution, scope, conversationId);
  resolution.artifactHash = packet.contentHash;
  resolution.artifactFilename = packet.filename;
  let memoryId = resolution.memoryId || null;
  if (scope === 'hosted' && !memoryId) {
    const agent = getAgent(resolveAgentId(ticket.agentId));
    const memoryText = [
      'RESOLVED: ' + ticket.title,
      'Customer: ' + ticket.customer + ' | Channel: ' + ticket.channel,
      'Symptoms: ' + ticket.description,
      'Diagnosis: ' + (resolution.diagnosis || (ticket.appliedMemoryId ? 'See the applied memory trace.' : 'Diagnosed during this ticket.')),
      'Fix applied: ' + resolution.fix,
      'Verification: ' + (resolution.verification || 'Fix applied and reply sent to the customer.'),
      'Outcome: ' + resolution.outcome,
    ].join('\n');
    const tokens = resolution.issueTokens || issueTokens(ticket.title, ticket.description);
    const added = await meko.addMemory({
      text: memoryText,
      conversationId,
      metadata: {
        kind: 'resolution',
        ticketId: ticket.id,
        customer: ticket.customer,
        channel: ticket.channel,
        agentId: agent.id,
        agentName: agent.name,
        fromMemory: resolution.fromMemory,
        appliedMemoryId: ticket.appliedMemoryId || null,
        appliedMemoryScore: resolution.appliedMemoryScore,
        appliedMemoryRankScore: resolution.appliedMemoryRankScore,
        appliedMemorySource: resolution.appliedMemorySource,
        appliedMemoryLearning: ticket.appliedMemoryLearning || null,
        appliedMemoryStoredBy: ticket.appliedMemoryStoredBy || null,
        artifactHash: packet.contentHash,
        artifactFilename: packet.filename,
        issueTokens: tokens,
        issueFingerprint: issueFingerprint(tokens),
        approval: ticket.approval || null,
        demo: false,
      },
    });
    memoryId = added.id;
    if (!memoryId) throw new MekoError('MEKO_ERROR', 'Meko stored the resolution but returned no memory id.', 'Check the memory list; the resolution may already be stored.');
    resolution.memoryId = memoryId;
  }
  await ticketStore().appendSession({
    ticketId: ticket.id,
    title: ticket.title,
    agentId: resolution.agentId,
    resolvedAt: resolution.resolvedAt,
    approvedAt: ticket.approval ? ticket.approval.reviewedAt : null,
    handleMinutes: resolution.handleMinutes,
    fromMemory: resolution.fromMemory,
    memoryId,
    artifactHash: packet.contentHash,
    scope,
    sandboxOwnerHash: scope === 'sandbox' ? ticket.sandboxOwnerHash : null,
    appliedMemoryId: ticket.appliedMemoryId || null,
    appliedMemoryScore: resolution.appliedMemoryScore,
    appliedMemoryRankScore: resolution.appliedMemoryRankScore,
    appliedMemorySource: resolution.appliedMemorySource,
    steps: (ticket.trace || []).length,
    contextTokensRetrieved: ticket.searchMetrics ? ticket.searchMetrics.retrievedContextTokens : null,
    queryContextTokens: ticket.searchMetrics ? ticket.searchMetrics.queryContextTokens : null,
    consistencyScore: consistencyFor(ticket, resolution.fix),
    approvalStatus: 'approved',
    approvalEdited: Boolean(ticket.approval && ticket.approval.edited),
  });
  if (scope === 'hosted') invalidateMemoriesCache();
  return packet;
}

async function handleResolve(id, body, context, req) {
  const ticket = await getAccessibleTicket(id, context, req, true);
  if (ticket.status === 'resolved') throw httpError(400, 'ALREADY_RESOLVED', 'This ticket is already resolved.', 'Open a new ticket for a new issue.');
  requireFields(body, ['fix']);
  checkLength(body.fix, 'fix');
  checkLength(body.diagnosis, 'diagnosis');
  checkLength(body.verification, 'verification');
  checkLength(body.outcome, 'outcome');
  const resolvedAt = nowIso();
  const handleMinutes = handleMinutesBetween(ticket.workStartedAt, resolvedAt);
  const outcome = optionalString(body, 'outcome', 'Resolved.');
  const diagnosis = optionalString(body, 'diagnosis', '');
  const verification = optionalString(body, 'verification', '');
  const fix = body.fix.trim();
  const fromMemory = Boolean(ticket.appliedMemoryId);
  const agent = getAgent(resolveAgentId(ticket.agentId));
  const minutesSaved = fromMemory ? minutesSavedForTicket(handleMinutes, BASELINE_HANDLE_MINUTES) : 0;
  const scope = ticketScope(ticket);
  const resolutionTokens = issueTokens(ticket.title, ticket.description);
  ticket.status = 'resolved';
  ticket.resolution = {
    outcome, diagnosis, fix, verification,
    memoryId: null,
    artifactHash: null,
    artifactFilename: null,
    agentId: agent.id,
    agentName: agent.name,
    handleMinutes,
    minutesSaved,
    resolvedAt,
    fromMemory,
    appliedMemoryScore: typeof ticket.appliedMemoryScore === 'number' ? ticket.appliedMemoryScore : null,
    appliedMemoryRankScore: typeof ticket.appliedMemoryRankScore === 'number' ? ticket.appliedMemoryRankScore : null,
    appliedMemorySource: ticket.appliedMemorySource || null,
    issueTokens: resolutionTokens,
    issueFingerprint: issueFingerprint(resolutionTokens),
  };
  // Human approval gate: a resolved ticket helps the customer at once,
  // but the fix becomes shared learning only after a person approves
  // it. Pending and rejected fixes are not searchable, do not move
  // metrics, and never enter shared memory.
  ticket.approval = {
    status: 'pending',
    submittedAt: resolvedAt,
    reviewedAt: null,
    reviewerRole: scope === 'sandbox' ? 'support lead in your sandbox' : 'operator',
    note: null,
    edited: false,
  };
  traceStep(ticket, 'approval-pending', 'Resolution submitted to the approval queue by ' + agent.name + '. It is not shared learning yet: a human must approve, edit and approve, or reject it first.');
  const packet = await storeDecisionPacket(ticket, ticket.resolution, scope, ticket.conversationId || null);
  ticket.resolution.artifactHash = packet.contentHash;
  ticket.resolution.artifactFilename = packet.filename;
  traceStep(ticket, 'decision-packet-stored', 'Decision packet stored as a Meko artifact with the pending approval state. Open it to read the whole ticket, matches considered, draft, trace, and verification back as one file.', packet.contentHash);
  await ticketStore().saveTicket(ticket);
  const sessions = scopedSessions(await ticketStore().readSessions(), scope, context);
  return { ticket: publicTicket(ticket), metrics: computeMetrics(sessions) };
}

async function handleApproval(id, body, context, req) {
  const existing = await ticketStore().getTicket(id);
  if (!existing) throw httpError(404, 'NOT_FOUND', 'No ticket with id ' + id + ' exists.', 'Go back to the queue and pick a ticket from the list.');
  const scope = ticketScope(existing);
  let ticket;
  if (scope === 'hosted') {
    requireOperator(req, 'Reviewing hosted approval');
    ticket = existing;
  } else {
    ticket = await getAccessibleTicket(id, context, req, true);
  }
  if (!body || !['approve', 'edit-approve', 'reject'].includes(body.action)) {
    throw httpError(400, 'BAD_ACTION', 'Approval action must be approve, edit-approve, or reject.', 'Pick one of the three review actions.');
  }
  checkLength(body.note, 'note');
  if (ticket.status !== 'resolved' || !ticket.resolution) {
    throw httpError(400, 'NOT_RESOLVED', 'Only a resolved ticket can be reviewed.', 'Resolve the ticket first; it then enters the approval queue.');
  }
  if (!ticket.approval) {
    throw httpError(409, 'LEGACY_APPROVED', 'This hosted resolution predates the approval queue and already stands as approved evidence.', 'No review action is needed.');
  }
  if (ticket.approval.status === 'approved' && body.action !== 'reject') {
    const sessions = scopedSessions(await ticketStore().readSessions(), scope, context);
    return { ticket: publicTicket(ticket), metrics: computeMetrics(sessions), alreadyApproved: true };
  }
  if (ticket.approval.status !== 'pending') {
    throw httpError(409, 'APPROVAL_CLOSED', 'This approval is already ' + ticket.approval.status + '.', 'The review decision is final for this resolution.');
  }
  const reviewedAt = nowIso();
  const reviewerRole = scope === 'sandbox' ? 'support lead in your sandbox' : 'operator';
  if (body.action === 'reject') {
    ticket.approval = { ...ticket.approval, status: 'rejected', reviewedAt, reviewerRole, note: optionalString(body, 'note', '') || null };
    traceStep(ticket, 'approval-rejected', 'Human review rejected this fix as shared learning. The customer resolution stands, but the fix will not be searchable, will not move metrics, and will not enter shared memory.');
    const packet = await storeDecisionPacket(ticket, ticket.resolution, scope, ticket.conversationId || null);
    ticket.resolution.artifactHash = packet.contentHash;
    ticket.resolution.artifactFilename = packet.filename;
    await ticketStore().saveTicket(ticket);
    const sessions = scopedSessions(await ticketStore().readSessions(), scope, context);
    return { ticket: publicTicket(ticket), metrics: computeMetrics(sessions) };
  }
  let edited = false;
  if (body.action === 'edit-approve') {
    requireFields(body, ['fix']);
    checkLength(body.fix, 'fix');
    checkLength(body.diagnosis, 'diagnosis');
    checkLength(body.verification, 'verification');
    checkLength(body.outcome, 'outcome');
    const next = {
      fix: body.fix.trim(),
      diagnosis: optionalString(body, 'diagnosis', ticket.resolution.diagnosis || ''),
      verification: optionalString(body, 'verification', ticket.resolution.verification || ''),
      outcome: optionalString(body, 'outcome', ticket.resolution.outcome || 'Resolved.'),
    };
    edited = next.fix !== ticket.resolution.fix || next.diagnosis !== (ticket.resolution.diagnosis || '')
      || next.verification !== (ticket.resolution.verification || '') || next.outcome !== ticket.resolution.outcome;
    Object.assign(ticket.resolution, next);
  }
  ticket.approval = { ...ticket.approval, status: 'approved', reviewedAt, reviewerRole, note: optionalString(body, 'note', '') || null, edited };
  traceStep(ticket, edited ? 'approval-edited' : 'approval-approved', edited
    ? 'Human review edited the resolution and approved it as shared learning. Only the edited fix below is searchable.'
    : 'Human review approved this fix as shared learning. It is now searchable and counted in metrics.');
  await finalizeApprovedResolution(ticket, context);
  traceStep(ticket, 'resolution-stored', scope === 'sandbox'
    ? 'Approved resolution stored in your sandbox session by ' + ticket.resolution.agentName + (ticket.resolution.fromMemory ? ' (solved from memory; ' + ticket.resolution.minutesSaved + ' min saved in sandbox).' : ' (solved fresh).') + ' Hosted evidence and shared memory were not changed.'
    : 'Approved resolution stored in Meko as a new memory by ' + ticket.resolution.agentName + (ticket.resolution.fromMemory ? ' (solved from memory; ' + ticket.resolution.minutesSaved + ' min saved).' : ' (solved fresh).'),
  ticket.resolution.memoryId || ticket.resolution.artifactHash);
  await ticketStore().saveTicket(ticket);
  const sessions = scopedSessions(await ticketStore().readSessions(), scope, context);
  return { ticket: publicTicket(ticket), metrics: computeMetrics(sessions) };
}


// Agent resolver, sandbox judge path only. The agent searches first,
// respects the weak-match gate, drafts from cited context, sends the
// sandbox reply, and resolves into the human approval queue. Weak or
// missing context escalates instead of inventing a fix. Hosted evidence
// can never be worked by this endpoint.
async function handleAgentResolve(id, context, req) {
  const ticket = await getAccessibleTicket(id, context, req, true);
  if (ticketScope(ticket) !== 'sandbox') {
    throw httpError(403, 'SANDBOX_ONLY', 'The agent resolver runs only in your sandbox session.', 'Open My sandbox and create or pick your own ticket.');
  }
  if (ticket.status === 'resolved') {
    throw httpError(400, 'ALREADY_RESOLVED', 'This ticket is already resolved.', 'Open a new ticket for a new issue.');
  }
  traceStep(ticket, 'agent-started', 'Agent resolver started. It will search memory, product knowledge, and past conversations before acting, and it will not apply a weak match.');
  await ticketStore().saveTicket(ticket);
  const searched = await handleSearchTicket(id, context, req);
  const current = await getAccessibleTicket(id, context, req, true);
  const built = await buildAgentResolution({ ticket: current, matches: searched.matches });
  if (built.strippedInstructionLines > 0) {
    traceStep(current, 'agent-injection-guard', 'Instruction-like text inside the ticket or retrieved context was treated as data and stripped from drafting (' + built.strippedInstructionLines + ' line' + (built.strippedInstructionLines === 1 ? '' : 's') + '). It did not change the gate, approval, or source rules.');
  }
  if (built.decision.action !== 'resolve-from-memory') {
    current.draftReply = built.draftReply;
    current.agentRun = {
      status: 'escalated',
      mode: built.mode,
      model: null,
      reason: built.decision.reason,
      strippedInstructionLines: built.strippedInstructionLines,
      at: nowIso(),
    };
    traceStep(current, 'agent-escalated', 'Agent escalated to a human. ' + built.decision.reason + ' A holding reply was drafted; no fix was applied and nothing entered shared learning.');
    await ticketStore().saveTicket(current);
    return { ticket: publicTicket(current), agentRun: current.agentRun, matches: searched.matches };
  }
  const match = built.decision.match;
  await handleApply(id, { memoryId: match.memoryId }, context, req);
  const applied = await getAccessibleTicket(id, context, req, true);
  applied.draftReply = built.draftReply;
  applied.agentRun = {
    status: 'resolved-pending-approval',
    mode: built.mode,
    model: built.model,
    usage: built.usage,
    fallbackReason: built.fallbackReason || null,
    appliedMemoryId: match.memoryId,
    appliedScore: match.score,
    strippedInstructionLines: built.strippedInstructionLines,
    at: nowIso(),
  };
  traceStep(applied, 'agent-resolved', built.mode === 'model'
    ? 'Agent resolved this ticket from cited verified context using the configured model, then sent the fix to human approval. It is not shared learning yet.'
    : 'Agent resolved this ticket with the deterministic resolver because no model is configured on this server. That fallback is not an LLM. The fix was sent to human approval and is not shared learning yet.', match.memoryId);
  await ticketStore().saveTicket(applied);
  await handleSendReply(id, context, req);
  const resolved = await handleResolve(id, {
    diagnosis: built.resolution.diagnosis,
    fix: built.resolution.fix,
    verification: built.resolution.verification,
    outcome: built.resolution.outcome,
  }, context, req);
  return { ...resolved, agentRun: applied.agentRun, matches: searched.matches };
}

// Operator-only bridge from a verified sandbox resolution to hosted
// evidence. This is how a genuine tester result enters shared memory
// and hosted metrics without letting every visitor write there.
async function handlePromoteEvidence(id, req) {
  requireOperator(req, 'Promoting sandbox evidence');
  const ticket = await ticketStore().getTicket(id);
  if (!ticket) throw httpError(404, 'NOT_FOUND', 'No ticket with id ' + id + ' exists.', 'Go back to the queue and pick a ticket from the list.');
  if (ticketScope(ticket) === 'hosted') return { ticket: publicTicket(ticket), alreadyHosted: true };
  if (ticket.status !== 'resolved' || !ticket.resolution || !ticket.resolution.fix) {
    throw httpError(400, 'NOT_RESOLVED', 'Only a resolved sandbox ticket can become hosted evidence.', 'Resolve the sandbox ticket first, then promote it.');
  }
  if (!ticket.approval || ticket.approval.status !== 'approved') {
    throw httpError(409, 'APPROVAL_REQUIRED', 'Only an approved sandbox resolution can become hosted evidence.', 'Approve the fix in the approval queue first.');
  }
  const conversationId = await housekeepingConversation();
  const resolution = { ...ticket.resolution };
  const packet = await storeDecisionPacket(ticket, resolution, 'hosted', conversationId, resolution.artifactHash || null);
  const memoryText = [
    'RESOLVED: ' + ticket.title,
    'Customer: ' + ticket.customer + ' | Channel: ' + ticket.channel,
    'Symptoms: ' + ticket.description,
    'Diagnosis: ' + (resolution.diagnosis || 'Diagnosed during this ticket.'),
    'Fix applied: ' + resolution.fix,
    'Verification: ' + (resolution.verification || 'Fix applied and reply sent to the customer.'),
    'Outcome: ' + (resolution.outcome || 'Resolved.'),
  ].join('\n');
  const tokens = issueTokens(ticket.title, ticket.description);
  const { id: memoryId } = await meko.addMemory({
    text: memoryText,
    conversationId,
    metadata: {
      kind: 'resolution',
      ticketId: ticket.id,
      customer: ticket.customer,
      channel: ticket.channel,
      agentId: resolution.agentId,
      agentName: resolution.agentName,
      fromMemory: Boolean(resolution.fromMemory),
      appliedMemoryId: ticket.appliedMemoryId || null,
      appliedMemoryScore: resolution.appliedMemoryScore,
      appliedMemoryRankScore: resolution.appliedMemoryRankScore,
      appliedMemorySource: resolution.appliedMemorySource,
      artifactHash: packet.contentHash,
      artifactFilename: packet.filename,
      sandboxPacketHash: resolution.artifactHash || null,
      issueTokens: tokens,
      issueFingerprint: issueFingerprint(tokens),
      demo: false,
    },
  });
  if (!memoryId) throw new MekoError('MEKO_ERROR', 'Meko stored the evidence memory but returned no memory id.', 'Check the memory list before retrying.');
  ticket.scope = 'hosted';
  ticket.sandboxOwnerHash = null;
  ticket.resolution = { ...resolution, memoryId, artifactHash: packet.contentHash, artifactFilename: packet.filename, sandboxArtifactHash: resolution.artifactHash || null };
  traceStep(ticket, 'evidence-promoted', 'Verified sandbox resolution promoted to hosted evidence by the operator. Shared memory and hosted metrics now include it.', memoryId);
  traceStep(ticket, 'decision-packet-stored', 'Hosted decision packet stored as a Meko artifact, linked to the sandbox packet it came from.', packet.contentHash);
  await ticketStore().saveTicket(ticket);
  await ticketStore().appendSession({
    ticketId: ticket.id,
    title: ticket.title,
    agentId: resolution.agentId,
    resolvedAt: resolution.resolvedAt,
    handleMinutes: resolution.handleMinutes,
    fromMemory: Boolean(resolution.fromMemory),
    memoryId,
    artifactHash: packet.contentHash,
    scope: 'hosted',
    sandboxOwnerHash: null,
    appliedMemoryId: ticket.appliedMemoryId || null,
    appliedMemoryScore: resolution.appliedMemoryScore,
    appliedMemoryRankScore: resolution.appliedMemoryRankScore,
    appliedMemorySource: resolution.appliedMemorySource,
    steps: (ticket.trace || []).length,
    contextTokensRetrieved: ticket.searchMetrics ? ticket.searchMetrics.retrievedContextTokens : null,
    queryContextTokens: ticket.searchMetrics ? ticket.searchMetrics.queryContextTokens : null,
    consistencyScore: consistencyFor(ticket, resolution.fix),
    approvalStatus: 'approved',
    approvalEdited: Boolean(ticket.approval && ticket.approval.edited),
  });
  invalidateMemoriesCache();
  return { ticket: publicTicket(ticket), alreadyHosted: false };
}

async function handleGetArtifact(hash, context, req) {
  if (!/^[a-f0-9]{64}$/.test(hash || '')) {
    throw httpError(400, 'BAD_ARTIFACT_HASH', 'That decision packet hash is not valid.', 'Open the packet from a ticket, match, or memory card.');
  }
  const conversationId = await housekeepingConversation();
  let artifact;
  try {
    artifact = await meko.getArtifact(hash, conversationId);
  } catch (err) {
    if (err && /ARTIFACT_NOT_FOUND|not found/i.test(String(err.message || ''))) {
      throw httpError(404, 'PACKET_NOT_FOUND', 'That decision packet could not be read from Meko.', 'Open the packet from a ticket, match, or memory card.');
    }
    throw err;
  }
  const packet = parseDecisionPacket(artifact.content);
  if (!packet) {
    throw httpError(404, 'PACKET_NOT_FOUND', 'That artifact is not a decision packet this desk can show.', 'Open the packet from a ticket, match, or memory card.');
  }
  if (packet.scope === 'sandbox' && !isOperator(req)) {
    const owner = await ticketStore().getTicket(packet.ticket.id);
    if (!owner || !ownsSandboxTicket(owner, context)) {
      throw httpError(404, 'PACKET_NOT_FOUND', 'That decision packet is not in your sandbox session.', 'Open the packet from your own sandbox ticket.');
    }
  }
  return {
    artifact: {
      contentHash: artifact.contentHash,
      filename: artifact.filename,
      contentType: artifact.contentType,
      sizeBytes: artifact.sizeBytes,
      storedIn: artifact.storedIn,
    },
    packet,
  };
}

async function handlePromote(id, req) {
  requireOperator(req, 'Promoting');
  const ticket = await ticketStore().getTicket(id);
  if (!ticket) throw httpError(404, 'NOT_FOUND', 'No ticket with id ' + id + ' exists.', 'Go back to the queue and pick a ticket from the list.');
  if (!ticket.resolution || !ticket.resolution.memoryId) {
    throw httpError(400, 'NOT_STORED', 'This ticket has no stored memory to promote yet.', 'Resolve the ticket first; the resolution is stored then.');
  }
  if (ticket.approval && ticket.approval.status !== 'approved') throw httpError(409, 'APPROVAL_REQUIRED', 'Only an approved fix can be promoted to shared knowledge.', 'Approve the fix in the approval queue first.');
  if (ticket.promoted) throw httpError(400, 'ALREADY_PROMOTED', 'This memory is already promoted to shared knowledge.', 'It is listed under promoted memories.');
  const conversationId = await ensureConversation(ticket);
  await meko.promoteMemory([ticket.resolution.memoryId], conversationId);
  ticket.promoted = true;
  traceStep(ticket, 'memory-promoted', 'Memory promoted to the datapack knowledge base for the whole team.', ticket.resolution.memoryId);
  await ticketStore().saveTicket(ticket);
  invalidateMemoriesCache();
  return { ticket: publicTicket(ticket) };
}

async function handleGetConversation(id, context, req) {
  const ticket = await getAccessibleTicket(id, context, req, false);
  if (ticketScope(ticket) === 'sandbox') {
    const messages = ticket.replySent ? [{ input: ticket.title + '. ' + ticket.description, output: ticket.draftReply || '', reasoning: ticket.appliedMemoryId ? 'Applied the stored fix from memory ' + ticket.appliedMemoryId + ' inside the sandbox session.' : 'Solved fresh inside the sandbox session.' }] : [];
    return { ticketId: id, conversation: null, messages, scope: 'sandbox' };
  }
  if (!ticket.conversationId) return { ticketId: id, conversation: null, messages: [] };
  const conv = await meko.getConversation(ticket.conversationId, true);
  return { ticketId: id, conversation: conv, messages: conv?.messages || conv?.turns || [] };
}

async function handleListConversations(req) {
  requireOperator(req, 'Listing conversations');
  const list = await meko.listConversations(20);
  return { conversations: list?.conversations || list || [] };
}

async function fetchMemoriesList() {
  const conversationId = await housekeepingConversation();
  // Enriched: get_all rows carry no metadata, so each row is read back
  // for its metadata (demo label, seed ticket, customer) and full text.
  const [regular, promoted] = await Promise.all([
    meko.getAllMemoriesEnriched({ page: 1, pageSize: 100, promoted: false, conversationId }),
    meko.getAllMemoriesEnriched({ page: 1, pageSize: 100, promoted: true, conversationId }),
  ]);
  const memories = [
    ...regular.memories.map((m) => ({ ...m, promoted: false, storedByAgent: storedByFromMetadata(m.metadata), trace: parseMemoryText(m.text) })),
    ...promoted.memories.map((m) => ({ ...m, promoted: true, storedByAgent: storedByFromMetadata(m.metadata), trace: parseMemoryText(m.text) })),
  ]
    .filter(isResolutionMemory)
    // A stored resolution always carries a fix; rows whose trace has no
    // fix are not resolutions. This hides the undeletable PROBE4 probe
    // memory (metadata {}, text "PROBE4 CORRECTED TEXT") from the list.
    // Search already excludes promoted memories, so only the list needs
    // this rule.
    .filter((m) => m.trace && m.trace.fix);
  return {
    memories,
    total: memories.length,
    rawTotal: regular.total + promoted.total,
    regularTotal: regular.total,
    promotedTotal: promoted.total,
    promotedResolutionTotal: memories.filter((m) => m.promoted).length,
    loadedRegular: regular.memories.length,
    loadedPromoted: promoted.memories.length,
    truncated: regular.memories.length < regular.total || promoted.memories.length < promoted.total,
  };
}

async function handleListMemories(forceRefresh) {
  const cached = memoriesCache.body;
  const fresh = cached && Date.now() - memoriesCache.at < MEMORIES_CACHE_TTL_MS;
  if (!forceRefresh && fresh) return withMemoriesMeta(cached, false, memoriesCache.at);
  if (!forceRefresh && cached) {
    // Stale-while-revalidate: answer now, refresh in the background.
    refreshMemoriesCache().catch(() => {});
    return withMemoriesMeta(cached, true, memoriesCache.at);
  }
  // No usable cache: fetch with a hard timeout inside the 10s function
  // cap, so a slow Meko call can never produce a 502.
  try {
    const body = await withFetchTimeout(refreshMemoriesCache());
    return withMemoriesMeta(body, false, Date.now());
  } catch (err) {
    if (cached) return withMemoriesMeta(cached, true, memoriesCache.at);
    if (err && err.message === 'MEMORIES_FETCH_TIMEOUT') {
      throw httpError(503, 'MEMORIES_LOADING', 'The memories list is still loading from Meko.', 'Wait a moment and press Try again.');
    }
    throw err;
  }
}

async function handleUpdateMemory(req, id, body) {
  requireOperator(req, 'Correcting a memory');
  requireFields(body, ['text']);
  checkLength(body.text, 'text');
  if (!parseMemoryText(body.text).fix) {
    throw httpError(400, 'NO_FIX', 'A corrected memory must keep its Fix applied line.', 'Keep the stored trace format, including the Fix applied line.');
  }
  const conv = await meko.createConversation('memory correction', { memoryId: id });
  // Seed memories are read-only: the twelve demo resolutions are the
  // shared starting data, and a correction would rewrite them for every
  // visitor. Only resolutions the team stored can be corrected.
  const existing = await meko.getMemory(id, conv.id);
  if (!existing || !existing.id) {
    throw httpError(404, 'MEMORY_NOT_FOUND', 'Meko could not read that memory. It may have been deleted.', 'Reload the memory list and pick a stored resolution.');
  }
  const metadata = (existing && existing.metadata) || {};
  if (metadata.seedTicket || metadata.demo) {
    throw httpError(403, 'SEED_MEMORY', 'Seed memories are read-only and cannot be corrected.', 'Pick a resolution the team stored, not a demo seed.');
  }
  await meko.updateMemory(id, body.text.trim(), conv.id);
  invalidateMemoriesCache();
  // Record the correction on the owning ticket's trace when one exists.
  const owner = (await ticketStore().listTickets()).find((t) => t.resolution && t.resolution.memoryId === id);
  if (owner) {
    traceStep(owner, 'memory-corrected', 'A lead corrected this stored memory. The correction is visible here and in Meko.', id);
    await ticketStore().saveTicket(owner);
  }
  const memory = await meko.getMemory(id, conv.id);
  return { memory: memory ? { ...memory, trace: parseMemoryText(memory.text) } : null };
}

async function handleMetrics(scope, context) {
  const wantedScope = scope === 'sandbox' ? 'sandbox' : 'hosted';
  if (wantedScope === 'sandbox' && !context) {
    throw httpError(400, 'SANDBOX_SESSION_REQUIRED', 'A sandbox session is required for sandbox metrics.', 'Reload the demo so your browser can start a sandbox session.');
  }
  const allSessions = await ticketStore().readSessions();
  const allTickets = await ticketStore().listTickets();
  const sessions = scopedSessions(allSessions, wantedScope, context);
  const tickets = scopedTickets(allTickets, wantedScope, context);
  const metrics = computeMetrics(sessions);
  const learning = summarizeLearning(buildLearningSignals({ tickets, sessions }));
  const artifactPackets = tickets.filter((ticket) => ticket.resolution && ticket.resolution.artifactHash).length;
  let mekoCounts = null;
  let mekoError = null;
  if (MEKO_CONFIGURED) {
    try {
      const list = await handleListMemories(false);
      mekoCounts = {
        memories: list.total,
        promotedMemories: list.promotedResolutionTotal,
        totalMemories: list.rawTotal,
        regularMemories: list.regularTotal,
        promotedRecords: list.promotedTotal,
        truncated: list.truncated,
      };
    } catch (err) {
      mekoError = err instanceof MekoError
        ? { code: err.code, message: err.message, recovery: err.recovery }
        : { code: 'MEKO_ERROR', message: String(err.message || err), recovery: 'Check your connection and your Meko key, then try again.' };
    }
  }
  const approval = {
    pending: tickets.filter((t) => t.approval && t.approval.status === 'pending').length,
    approved: tickets.filter((t) => t.approval && t.approval.status === 'approved').length,
    rejected: tickets.filter((t) => t.approval && t.approval.status === 'rejected').length,
    legacyApproved: tickets.filter((t) => t.status === 'resolved' && !t.approval).length,
  };
  return {
    ...metrics,
    scope: wantedScope,
    artifactPackets,
    learning,
    approval,
    comparison: computeComparison(sessions),
    knowledge: {
      productDocumentsInRepo: 4,
      ingestion: 'Idempotent script: scripts/ingest-knowledge.js. Search labels product knowledge separately from verified fixes.',
    },
    agent: {
      sandboxResolver: true,
      modelConfigured: Boolean(modelConfig()),
      fallback: 'Deterministic resolver, labelled as not an LLM, when no model is configured or model output fails validation.',
      gate: 'Verified fixes only at relevance 0.50 or higher with a safe margin. Weak context escalates to a human.',
    },
    benchmark: BENCHMARK_SUMMARY,
    postgres: {
      directAccess: 'Meko documents AMP Postgres databases inside a datapack. Conversation history and memory are not exposed as user-facing tables.',
      usedHere: false,
      note: 'No AMP database has been created for this desk, so direct Postgres is not claimed. Creating one needs an owner action, a one-time password, and an allow-listed endpoint.',
    },
    memories: wantedScope === 'hosted' ? mekoCounts : null,
    mekoError: wantedScope === 'hosted' ? mekoError : null,
  };
}

async function handleSeedDemo(req) {
  requireOperator(req, 'Loading demo data into shared memory');
  const conversationId = await housekeepingConversation();
  const [regular, promoted] = await Promise.all([
    meko.getAllMemoriesEnriched({ page: 1, pageSize: 100, promoted: false, conversationId }),
    meko.getAllMemoriesEnriched({ page: 1, pageSize: 100, promoted: true, conversationId }),
  ]);
  // If any row could not be read back for its metadata, the seed check
  // cannot tell present from absent. Refuse to seed rather than store
  // duplicate seeds over a transient read failure.
  if ([...regular.memories, ...promoted.memories].some((m) => m.metadataMissing)) {
    throw httpError(503, 'SEED_CHECK_FAILED', 'Demo data could not be checked in memory right now.', 'Wait a moment and press Load demo data again.');
  }
  // A seed counts as present whether it sits in regular memory or was
  // already promoted to shared knowledge; never store it twice.
  const seededIds = new Set(
    [...regular.memories, ...promoted.memories]
      .map((m) => m.metadata && m.metadata.seedTicket)
      .filter(Boolean),
  );
  const created = [];
  const skipped = [];
  for (const seed of SEED_TICKETS) {
    if (seededIds.has(seed.seedTicket)) { skipped.push(seed.seedTicket); continue; }
    const seedConv = await meko.createConversation('Seed: ' + seed.title, { seedTicket: seed.seedTicket });
    const { id } = await meko.addMemory({
      text: buildMemoryText(seed),
      conversationId: seedConv.id,
      metadata: {
        kind: 'resolution',
        demo: true,
        seedTicket: seed.seedTicket,
        customer: seed.customer,
        channel: seed.channel,
        fromMemory: false,
      },
    });
    created.push({ seedTicket: seed.seedTicket, memoryId: id });
  }
  if (created.length > 0) invalidateMemoriesCache();
  return { created, skipped, total: SEED_TICKETS.length };
}

// --- Static files -----------------------------------------------------------

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

function serveStatic(req, res) {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  const file = path.join(PUBLIC_DIR, urlPath);
  if (file !== PUBLIC_DIR && !file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

// --- Router -----------------------------------------------------------------
// The request handler is a named function so the Vercel serverless adapter
// (api/index.js) can reuse it without starting an HTTP server.

async function handleRequest(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost');
    const parts = url.pathname.split('/').filter(Boolean);

    if (parts[0] !== 'api') { serveStatic(req, res); return; }

    const context = sandboxContext(req, getHeader);
    const limited = checkRateLimit(req);
    if (limited) {
      return sendJson(res, 429, { error: { code: 'RATE_LIMITED', message: 'Too many requests. Wait ' + limited.retryAfter + ' seconds and try again.', recovery: 'Slow down a little, then retry.' } }, { 'Retry-After': String(limited.retryAfter) });
    }

    if (req.method === 'GET' && url.pathname === '/api/health') return sendJson(res, 200, await handleHealth());
    if (req.method === 'GET' && url.pathname === '/api/agents') return sendJson(res, 200, await handleListAgents());
    if (req.method === 'GET' && url.pathname === '/api/tickets') return sendJson(res, 200, await handleListTickets(url.searchParams.get('agent'), url.searchParams.get('scope'), context));
    if (req.method === 'POST' && url.pathname === '/api/tickets') return sendJson(res, 201, await handleCreateTicket(await readBody(req), context, req));
    if (req.method === 'GET' && parts[1] === 'tickets' && parts[2] && parts.length === 3) return sendJson(res, 200, await handleGetTicket(parts[2], context, req));
    if (req.method === 'POST' && parts[1] === 'tickets' && parts[3] === 'search') return sendJson(res, 200, await handleSearchTicket(parts[2], context, req));
    if (req.method === 'POST' && parts[1] === 'tickets' && parts[3] === 'apply') return sendJson(res, 200, await handleApply(parts[2], await readBody(req), context, req));
    if (req.method === 'POST' && parts[1] === 'tickets' && parts[3] === 'resolve-conflict') return sendJson(res, 200, await handleResolveConflict(parts[2], await readBody(req), context, req));
    if (req.method === 'POST' && parts[1] === 'tickets' && parts[3] === 'dismiss-conflict') return sendJson(res, 200, await handleDismissConflict(parts[2], await readBody(req), context, req));
    if (req.method === 'POST' && parts[1] === 'tickets' && parts[3] === 'draft') return sendJson(res, 200, await handleDraft(parts[2], await readBody(req), context, req));
    if (req.method === 'POST' && parts[1] === 'tickets' && parts[3] === 'send-reply') return sendJson(res, 200, await withTicketAction(parts[2], 'send-reply', () => handleSendReply(parts[2], context, req)));
    if (req.method === 'POST' && parts[1] === 'tickets' && parts[3] === 'resolve') { const body = await readBody(req); return sendJson(res, 200, await withTicketAction(parts[2], 'resolve', () => handleResolve(parts[2], body, context, req))); }
    if (req.method === 'POST' && parts[1] === 'tickets' && parts[3] === 'agent-resolve') { await readBody(req); return sendJson(res, 200, await withTicketAction(parts[2], 'agent-resolve', () => handleAgentResolve(parts[2], context, req))); }
    if (req.method === 'POST' && parts[1] === 'tickets' && parts[3] === 'approval') { const body = await readBody(req); return sendJson(res, 200, await withTicketAction(parts[2], 'approval', () => handleApproval(parts[2], body, context, req))); }
    if (req.method === 'POST' && parts[1] === 'tickets' && parts[3] === 'promote') return sendJson(res, 200, await handlePromote(parts[2], req));
    if (req.method === 'POST' && parts[1] === 'tickets' && parts[3] === 'promote-evidence') return sendJson(res, 200, await handlePromoteEvidence(parts[2], req));
    if (req.method === 'GET' && parts[1] === 'artifacts' && parts[2]) return sendJson(res, 200, await handleGetArtifact(parts[2], context, req));
    if (req.method === 'GET' && parts[1] === 'tickets' && parts[3] === 'conversation') return sendJson(res, 200, await handleGetConversation(parts[2], context, req));
    if (req.method === 'GET' && url.pathname === '/api/conversations') return sendJson(res, 200, await handleListConversations(req));
    if (req.method === 'GET' && url.pathname === '/api/memories') return sendJson(res, 200, await handleListMemories(url.searchParams.get('refresh') === '1'));
    if (req.method === 'PATCH' && parts[1] === 'memories' && parts[2]) return sendJson(res, 200, await handleUpdateMemory(req, parts[2], await readBody(req)));
    if (req.method === 'GET' && url.pathname === '/api/metrics') return sendJson(res, 200, await handleMetrics(url.searchParams.get('scope'), context));
    if (req.method === 'POST' && url.pathname === '/api/seed-demo') return sendJson(res, 200, await handleSeedDemo(req));

    return sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'No route for ' + req.method + ' ' + url.pathname + '.', recovery: 'Check the address and try again.' } });
  } catch (err) {
    sendError(res, err);
  }
}

const server = http.createServer(handleRequest);

if (require.main === module) {
  server.listen(PORT, () => {
    console.log('already-solved listening on http://localhost:' + PORT);
    console.log('Meko key configured: ' + (MEKO_CONFIGURED ? 'yes' : 'NO - set MEKO_API_KEY'));
    console.log('Data directory: ' + DATA_DIR);
  });
}

module.exports = { server, handleRequest, parseMemoryText, buildDraftReply };
