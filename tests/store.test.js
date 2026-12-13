// Ticket stores — already-solved
// Covers both backends behind the same async method surface:
//   - the local JSON file store (server/lib/store.js), used by local
//     dev and the tests;
//   - the Netlify Blobs store (server/lib/blob-store.js), used live,
//     exercised here against an in-memory fake Blobs client so the
//     tests need no network and no Blobs context.
// The point of the Blob store is the bug it fixes: /tmp is per-instance
// on Netlify, so 20 concurrent GET /api/tickets once returned 1 ticket
// on 14 calls and 19 on 6. Two store instances sharing one Blobs
// client must see the same queue, and 20 parallel reads must all agree.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const { createStore } = require('../server/lib/store');
const { createBlobStore } = require('../server/lib/blob-store');

// In-memory stand-in for a @netlify/blobs store handle: one shared Map
// plays the role of the Blobs service, so two createBlobStore() calls
// over the same fake are two function instances sharing one store.
function createFakeBlobs() {
  const map = new Map();
  return {
    map,
    async get(key, opts) {
      const value = map.get(key);
      if (value === undefined) return null;
      return opts && opts.type === 'json' ? JSON.parse(JSON.stringify(value)) : value;
    },
    async setJSON(key, value) {
      map.set(key, JSON.parse(JSON.stringify(value)));
    },
    async set(key, value) {
      map.set(key, value);
    },
    async delete(key) {
      map.delete(key);
    },
    async list(opts) {
      const prefix = (opts && opts.prefix) || '';
      const blobs = [...map.keys()]
        .filter((k) => k.startsWith(prefix))
        .sort()
        .map((k) => ({ key: k, etag: 'fake-etag' }));
      return { blobs, directories: [] };
    },
  };
}

function fakeTicket(id, title) {
  return {
    id,
    title: title || ('Ticket ' + id),
    customer: 'Test Customer',
    channel: 'chat',
    description: 'Something is broken.',
    status: 'open',
    createdAt: new Date().toISOString(),
    trace: [],
  };
}

test('file store: save/get/list/update round-trip, missing ticket is null', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-store-'));
  try {
    const store = createStore(dir);
    assert.equal(store.backend, 'file');
    assert.deepEqual(await store.listTickets(), []);
    assert.equal(await store.getTicket('nope'), null);

    const a = fakeTicket('tkt-a');
    const b = fakeTicket('tkt-b');
    await store.saveTicket(a);
    await store.saveTicket(b);
    assert.equal((await store.listTickets()).length, 2);
    assert.deepEqual(await store.getTicket('tkt-a'), a);

    const updated = { ...a, status: 'resolved' };
    await store.saveTicket(updated);
    assert.equal((await store.listTickets()).length, 2);
    assert.equal((await store.getTicket('tkt-a')).status, 'resolved');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('file store: sessions append/read, writeSessions replaces the log', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-store-'));
  try {
    const store = createStore(dir);
    assert.deepEqual(await store.readSessions(), []);
    await store.appendSession({ ticketId: 'tkt-a', resolvedAt: '2026-12-06T10:00:00.000Z', fromMemory: true });
    await store.appendSession({ ticketId: 'tkt-b', resolvedAt: '2026-12-06T10:01:00.000Z', fromMemory: false });
    await store.appendSession({ ticketId: 'tkt-a', resolvedAt: '2026-12-06T10:03:00.000Z', fromMemory: true });
    const sessions = await store.readSessions();
    assert.equal(sessions.length, 2, 'a retried resolve must not count one ticket twice');
    assert.equal(sessions[0].ticketId, 'tkt-a');

    await store.writeSessions([{ ticketId: 'tkt-c', resolvedAt: '2026-12-06T10:02:00.000Z', fromMemory: true }]);
    const replaced = await store.readSessions();
    assert.equal(replaced.length, 1);
    assert.equal(replaced[0].ticketId, 'tkt-c');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('blob store (fake client): save/get/list/update round-trip, missing ticket is null', async () => {
  const store = createBlobStore(createFakeBlobs());
  assert.equal(store.backend, 'blobs');
  assert.deepEqual(await store.listTickets(), []);
  assert.equal(await store.getTicket('nope'), null);

  await store.saveTicket(fakeTicket('tkt-a'));
  await store.saveTicket(fakeTicket('tkt-b'));
  assert.equal((await store.listTickets()).length, 2);
  assert.equal((await store.getTicket('tkt-b')).title, 'Ticket tkt-b');

  await store.saveTicket({ ...fakeTicket('tkt-a'), status: 'resolved' });
  assert.equal((await store.listTickets()).length, 2);
  assert.equal((await store.getTicket('tkt-a')).status, 'resolved');
});

test('blob store: two instances sharing one client see each other immediately', async () => {
  const fake = createFakeBlobs();
  const instanceA = createBlobStore(fake);
  const instanceB = createBlobStore(fake);

  await instanceA.saveTicket(fakeTicket('tkt-a', 'Written by A'));
  // B never wrote anything, yet reads A's ticket: this is the read
  // that failed on /tmp, where B would have seen an empty queue.
  assert.equal((await instanceB.listTickets()).length, 1);
  assert.equal((await instanceB.getTicket('tkt-a')).title, 'Written by A');

  await instanceB.saveTicket(fakeTicket('tkt-b', 'Written by B'));
  assert.equal((await instanceA.listTickets()).length, 2);
});

test('blob store: 20 parallel reads after parallel creates all agree', async () => {
  const fake = createFakeBlobs();
  const instanceA = createBlobStore(fake);
  const instanceB = createBlobStore(fake);

  // Five tickets created concurrently from two "instances", as five
  // judges opening the demo at once would.
  await Promise.all([
    instanceA.saveTicket(fakeTicket('tkt-1')),
    instanceA.saveTicket(fakeTicket('tkt-2')),
    instanceB.saveTicket(fakeTicket('tkt-3')),
    instanceB.saveTicket(fakeTicket('tkt-4')),
    instanceA.saveTicket(fakeTicket('tkt-5')),
  ]);

  // Twenty concurrent reads, alternating instances: every one must
  // return the same five tickets. (The /tmp bug returned 1 ticket on
  // most reads and 19 on a few, for the same reason.)
  const reads = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      (i % 2 === 0 ? instanceA : instanceB).listTickets()),
  );
  const ids = (tickets) => tickets.map((t) => t.id).sort().join(',');
  const expected = 'tkt-1,tkt-2,tkt-3,tkt-4,tkt-5';
  for (const tickets of reads) {
    assert.equal(tickets.length, 5);
    assert.equal(ids(tickets), expected);
  }
});

test('blob store: sessions append/read, writeSessions replaces the log', async () => {
  const store = createBlobStore(createFakeBlobs());
  assert.deepEqual(await store.readSessions(), []);
  await store.appendSession({ ticketId: 'tkt-a', resolvedAt: '2026-12-06T10:00:00.000Z', fromMemory: true });
  await store.appendSession({ ticketId: 'tkt-b', resolvedAt: '2026-12-06T10:01:00.000Z', fromMemory: false });
  await store.appendSession({ ticketId: 'tkt-a', resolvedAt: '2026-12-06T10:03:00.000Z', fromMemory: true });
  const sessions = await store.readSessions();
  assert.equal(sessions.length, 2, 'a retried resolve must not count one ticket twice');
  assert.equal(sessions[0].ticketId, 'tkt-a');

  await store.writeSessions([{ ticketId: 'tkt-c', resolvedAt: '2026-12-06T10:02:00.000Z', fromMemory: true }]);
  const replaced = await store.readSessions();
  assert.equal(replaced.length, 1);
  assert.equal(replaced[0].ticketId, 'tkt-c');
});

// --- Backend selection (server/lib/ticket-store.js) -------------------------

function freshTicketStoreModule() {
  delete require.cache[require.resolve('../server/lib/ticket-store.js')];
  return require('../server/lib/ticket-store.js');
}

test('selection: TICKET_STORE=file gives the file store; unset without a Blobs context falls back to it', async (t) => {
  const prevMode = process.env.TICKET_STORE;
  const prevContext = process.env.NETLIFY_BLOBS_CONTEXT;
  const prevDir = process.env.DATA_DIR;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-select-'));
  try {
    delete process.env.NETLIFY_BLOBS_CONTEXT;

    process.env.TICKET_STORE = 'file';
    process.env.DATA_DIR = dir;
    let mod = freshTicketStoreModule();
    assert.equal(mod.createTicketStore({ dataDir: dir }).backend, 'file');

    delete process.env.TICKET_STORE;
    mod = freshTicketStoreModule();
    assert.equal(mod.createTicketStore({ dataDir: dir }).backend, 'file');
  } finally {
    if (prevMode === undefined) delete process.env.TICKET_STORE; else process.env.TICKET_STORE = prevMode;
    if (prevContext === undefined) delete process.env.NETLIFY_BLOBS_CONTEXT; else process.env.NETLIFY_BLOBS_CONTEXT = prevContext;
    if (prevDir === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = prevDir;
    fs.rmSync(dir, { recursive: true, force: true });
    t.after(() => { delete require.cache[require.resolve('../server/lib/ticket-store.js')]; });
  }
});

test('selection: TICKET_STORE=blobs without a Blobs context fails loudly, unknown values fail too', async (t) => {
  const prevMode = process.env.TICKET_STORE;
  const prevContext = process.env.NETLIFY_BLOBS_CONTEXT;
  try {
    delete process.env.NETLIFY_BLOBS_CONTEXT;

    process.env.TICKET_STORE = 'blobs';
    const mod = freshTicketStoreModule();
    assert.throws(() => mod.createTicketStore({}), /not been configured/i);

    process.env.TICKET_STORE = 'redis';
    assert.throws(() => mod.createTicketStore({}), /Unknown TICKET_STORE/);
  } finally {
    if (prevMode === undefined) delete process.env.TICKET_STORE; else process.env.TICKET_STORE = prevMode;
    if (prevContext === undefined) delete process.env.NETLIFY_BLOBS_CONTEXT; else process.env.NETLIFY_BLOBS_CONTEXT = prevContext;
    t.after(() => { delete require.cache[require.resolve('../server/lib/ticket-store.js')]; });
  }
});

test('server health reports the live ticket store backend (file, locally)', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-health-'));
  const prevKey = process.env.MEKO_API_KEY;
  const prevDir = process.env.DATA_DIR;
  const prevMode = process.env.TICKET_STORE;
  const prevContext = process.env.NETLIFY_BLOBS_CONTEXT;
  try {
    delete process.env.MEKO_API_KEY;
    delete process.env.TICKET_STORE;
    delete process.env.NETLIFY_BLOBS_CONTEXT;
    process.env.DATA_DIR = dir;
    delete require.cache[require.resolve('../server/index.js')];
    const { server } = require('../server/index.js');
    await new Promise((resolve) => server.listen(0, resolve));
    t.after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
    const base = 'http://127.0.0.1:' + server.address().port;
    const health = await new Promise((resolve, reject) => {
      http.get(base + '/api/health', (res) => {
        let body = '';
        res.on('data', (c) => { body += c; });
        res.on('end', () => resolve(JSON.parse(body)));
      }).on('error', reject);
    });
    assert.equal(health.status, 'ok');
    assert.equal(health.ticketStore, 'file');
  } finally {
    if (prevKey === undefined) delete process.env.MEKO_API_KEY; else process.env.MEKO_API_KEY = prevKey;
    if (prevDir === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = prevDir;
    if (prevMode === undefined) delete process.env.TICKET_STORE; else process.env.TICKET_STORE = prevMode;
    if (prevContext === undefined) delete process.env.NETLIFY_BLOBS_CONTEXT; else process.env.NETLIFY_BLOBS_CONTEXT = prevContext;
    delete require.cache[require.resolve('../server/index.js')];
  }
});

// --- Lazy store creation + Blobs context wiring (6 Dec 2026 fix) -------
// The wiring bug: the server created the ticket store once at require
// time, before any Netlify invocation existed, and the adapter never
// connected the event's Blobs context — so getStore() found nothing
// and production silently ran on the per-instance file store. The
// store must be created lazily (first use inside a request) and the
// adapter must connect the context first. The second trap, found live
// the same day: the SDK's connectLambda() also sets edgeURL, and with
// consistency 'strong' every read then throws BlobsConsistencyError
// (the Lambda payload carries no uncachedEdgeURL) — so the adapter
// decodes event.blobs itself and sets siteID + token only, no
// edgeURL, and the client talks to the Blobs API (the origin) instead.
// These tests exercise that path with a fake Lambda event; getStore()
// only constructs a client, so no network is involved.

function fakeLambdaEvent() {
  // Same shape Netlify injects: base64 JSON { url, token } in
  // event.blobs, plus the site/deploy id headers.
  const payload = Buffer.from(JSON.stringify({ url: 'https://example.invalid', token: 'fake-token' })).toString('base64');
  return {
    blobs: payload,
    headers: { 'x-nf-deploy-id': 'test-deploy', 'x-nf-site-id': 'test-site' },
  };
}

function freshServerModule() {
  delete require.cache[require.resolve('../server/index.js')];
  return require('../server/index.js');
}

function freshAdapterModule() {
  delete require.cache[require.resolve('../server/index.js')];
  delete require.cache[require.resolve('../netlify/functions/api.js')];
  return require('../netlify/functions/api.js');
}

test('lazy init: requiring the server with TICKET_STORE=blobs and no Blobs context does not throw', (t) => {
  const prevMode = process.env.TICKET_STORE;
  const prevContext = process.env.NETLIFY_BLOBS_CONTEXT;
  try {
    delete process.env.NETLIFY_BLOBS_CONTEXT;
    process.env.TICKET_STORE = 'blobs';
    // Before the fix this threw MissingBlobsEnvironmentError at require
    // time, because the store was created eagerly. Now the store is
    // created on first use, so require must succeed.
    assert.doesNotThrow(() => freshServerModule());
  } finally {
    if (prevMode === undefined) delete process.env.TICKET_STORE; else process.env.TICKET_STORE = prevMode;
    if (prevContext === undefined) delete process.env.NETLIFY_BLOBS_CONTEXT; else process.env.NETLIFY_BLOBS_CONTEXT = prevContext;
    delete require.cache[require.resolve('../server/index.js')];
    t.after(() => { delete require.cache[require.resolve('../server/index.js')]; });
  }
});

test('context wiring: a siteID + token context makes selection pick the Blobs store, no network', (t) => {
  const prevMode = process.env.TICKET_STORE;
  const prevContext = process.env.NETLIFY_BLOBS_CONTEXT;
  try {
    delete process.env.NETLIFY_BLOBS_CONTEXT;
    // The exact context shape the adapter sets from a Lambda event:
    // siteID + token, deliberately no edgeURL (see connectBlobsContext).
    const { setEnvironmentContext } = require('@netlify/blobs');
    setEnvironmentContext({ siteID: 'test-site', token: 'fake-token', deployID: 'test-deploy' });

    process.env.TICKET_STORE = 'blobs';
    let mod = freshTicketStoreModule();
    assert.equal(mod.createTicketStore({}).backend, 'blobs');

    // Auto-detect also finds it once the context exists.
    delete process.env.TICKET_STORE;
    mod = freshTicketStoreModule();
    assert.equal(mod.createTicketStore({}).backend, 'blobs');
  } finally {
    if (prevMode === undefined) delete process.env.TICKET_STORE; else process.env.TICKET_STORE = prevMode;
    if (prevContext === undefined) delete process.env.NETLIFY_BLOBS_CONTEXT; else process.env.NETLIFY_BLOBS_CONTEXT = prevContext;
    t.after(() => { delete require.cache[require.resolve('../server/lib/ticket-store.js')]; });
  }
});

test('server health reports blobs after the context is connected (full lazy path, no network)', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-health-blobs-'));
  const prevKey = process.env.MEKO_API_KEY;
  const prevDir = process.env.DATA_DIR;
  const prevMode = process.env.TICKET_STORE;
  const prevContext = process.env.NETLIFY_BLOBS_CONTEXT;
  try {
    delete process.env.MEKO_API_KEY;
    delete process.env.NETLIFY_BLOBS_CONTEXT;
    process.env.DATA_DIR = dir;
    process.env.TICKET_STORE = 'blobs';
    // Require first, with no context: must not throw (lazy init).
    const { server } = freshServerModule();
    await new Promise((resolve) => server.listen(0, resolve));
    t.after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
    const base = 'http://127.0.0.1:' + server.address().port;
    // Then the invocation connects the context, exactly as the
    // Netlify adapter does before handleRequest.
    const { setEnvironmentContext } = require('@netlify/blobs');
    setEnvironmentContext({ siteID: 'test-site', token: 'fake-token' });
    const health = await new Promise((resolve, reject) => {
      http.get(base + '/api/health', (res) => {
        let body = '';
        res.on('data', (c) => { body += c; });
        res.on('end', () => resolve(JSON.parse(body)));
      }).on('error', reject);
    });
    assert.equal(health.status, 'ok');
    assert.equal(health.ticketStore, 'blobs');
  } finally {
    if (prevKey === undefined) delete process.env.MEKO_API_KEY; else process.env.MEKO_API_KEY = prevKey;
    if (prevDir === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = prevDir;
    if (prevMode === undefined) delete process.env.TICKET_STORE; else process.env.TICKET_STORE = prevMode;
    if (prevContext === undefined) delete process.env.NETLIFY_BLOBS_CONTEXT; else process.env.NETLIFY_BLOBS_CONTEXT = prevContext;
    delete require.cache[require.resolve('../server/index.js')];
  }
});

test('Netlify adapter: a fake Lambda event makes /api/health report blobs (no edgeURL, no network)', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-adapter-blobs-'));
  const prevKey = process.env.MEKO_API_KEY;
  const prevDir = process.env.DATA_DIR;
  const prevMode = process.env.TICKET_STORE;
  const prevContext = process.env.NETLIFY_BLOBS_CONTEXT;
  try {
    delete process.env.MEKO_API_KEY;
    delete process.env.TICKET_STORE;
    delete process.env.NETLIFY_BLOBS_CONTEXT;
    process.env.DATA_DIR = dir;
    const { handler } = freshAdapterModule();
    // The real production path: an event carrying event.blobs plus the
    // site/deploy headers. The adapter must decode it, set the context
    // without an edgeURL, and the lazily created store must be Blobs.
    const event = { ...fakeLambdaEvent(), httpMethod: 'GET', path: '/api/health', body: '' };
    const result = await handler(event);
    assert.equal(result.statusCode, 200);
    const health = JSON.parse(result.body);
    assert.equal(health.status, 'ok');
    assert.equal(health.ticketStore, 'blobs');
    // And the context the adapter set carries no edgeURL: a strong
    // read through it must not hit the BlobsConsistencyError trap.
    const context = JSON.parse(Buffer.from(process.env.NETLIFY_BLOBS_CONTEXT, 'base64').toString('utf8'));
    assert.equal(context.siteID, 'test-site');
    assert.equal(context.edgeURL, undefined);
  } finally {
    if (prevKey === undefined) delete process.env.MEKO_API_KEY; else process.env.MEKO_API_KEY = prevKey;
    if (prevDir === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = prevDir;
    if (prevMode === undefined) delete process.env.TICKET_STORE; else process.env.TICKET_STORE = prevMode;
    if (prevContext === undefined) delete process.env.NETLIFY_BLOBS_CONTEXT; else process.env.NETLIFY_BLOBS_CONTEXT = prevContext;
    delete require.cache[require.resolve('../server/index.js')];
    delete require.cache[require.resolve('../netlify/functions/api.js')];
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Netlify adapter: an event without blobs skips the context and falls back to the file store', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'already-solved-adapter-'));
  const prevKey = process.env.MEKO_API_KEY;
  const prevDir = process.env.DATA_DIR;
  const prevMode = process.env.TICKET_STORE;
  const prevContext = process.env.NETLIFY_BLOBS_CONTEXT;
  try {
    delete process.env.MEKO_API_KEY;
    delete process.env.TICKET_STORE;
    delete process.env.NETLIFY_BLOBS_CONTEXT;
    process.env.DATA_DIR = dir;
    const { handler } = freshAdapterModule();
    // A direct/local invocation carries no event.blobs: the adapter
    // must not crash, and the server falls back to the file store.
    const result = await handler({ httpMethod: 'GET', path: '/api/health', headers: {}, body: '' });
    assert.equal(result.statusCode, 200);
    const health = JSON.parse(result.body);
    assert.equal(health.status, 'ok');
    assert.equal(health.ticketStore, 'file');
  } finally {
    if (prevKey === undefined) delete process.env.MEKO_API_KEY; else process.env.MEKO_API_KEY = prevKey;
    if (prevDir === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = prevDir;
    if (prevMode === undefined) delete process.env.TICKET_STORE; else process.env.TICKET_STORE = prevMode;
    if (prevContext === undefined) delete process.env.NETLIFY_BLOBS_CONTEXT; else process.env.NETLIFY_BLOBS_CONTEXT = prevContext;
    delete require.cache[require.resolve('../server/index.js')];
    delete require.cache[require.resolve('../netlify/functions/api.js')];
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
