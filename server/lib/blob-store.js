// Netlify Blobs ticket store — already-solved
// Same method surface as the local JSON store (server/lib/store.js),
// but backed by a site-scoped Netlify Blobs store, so every function
// instance reads and writes the same ticket queue.
//
// Why Blobs, why this shape (decided 6 Dec 2026; see docs/deploy-demo.md):
//   - /tmp is per-instance on Netlify: 20 concurrent GET /api/tickets
//     returned 1 ticket on 14 calls and 19 on 6. Blobs is the platform's
//     shared store: the credentials arrive on each function event and
//     the adapter connects them per invocation (siteID + token only,
//     no edge URL — see netlify/functions/api.js), and the server
//     creates the store lazily after that (server/index.js) — NOT
//     zero-config at require time: creating the store before the
//     context is connected silently falls back to the file store
//     (wiring bug fixed 6 Dec 2026). Blobs is included on the Free
//     plan's credit pool, and a site-scoped store persists across
//     deploys.
//   - One key per ticket / one key per session entry: creates never
//     overwrite each other, so there is no read-modify-write race on a
//     shared list document. Netlify itself warns against RMW on a blob
//     key; per-key writes are last-write-wins only for the same ticket.
//   - Strong consistency: a write is visible to every instance the
//     moment it returns (the default is eventual, up to 60s drift).
//   - Tickets persist across deploys. The hosted store holds genuine
//     tester evidence, so it must not be cleared to recreate an empty
//     dashboard. Any state change needs an explicit preflight decision.
'use strict';

const STORE_NAME = 'already-solved-desk';
const TICKETS_PREFIX = 'tickets/';
const SESSIONS_PREFIX = 'sessions/';

function ticketKey(id) {
  return TICKETS_PREFIX + id + '.json';
}

function sessionKey(entry) {
  // One key per ticket, so a retried resolve overwrites its own session
  // entry instead of counting the ticket twice. Entries without a
  // ticket id keep a unique key.
  if (entry && typeof entry.ticketId === 'string' && entry.ticketId) {
    return SESSIONS_PREFIX + entry.ticketId.replace(/[^A-Za-z0-9_-]/g, '_') + '.json';
  }
  return SESSIONS_PREFIX + Date.now().toString(36) + '-' +
    Math.random().toString(16).slice(2, 10) + '.json';
}

function isTicket(value) {
  return value && typeof value === 'object' && typeof value.id === 'string';
}

// client: a @netlify/blobs store handle (getStore result). Injected so
// tests can pass an in-memory fake; production passes the real handle.
function createBlobStore(client) {
  if (!client || typeof client.get !== 'function' || typeof client.setJSON !== 'function') {
    throw new Error('createBlobStore needs a Blobs store handle (get/setJSON/list/delete).');
  }

  return {
    backend: 'blobs',

    async listTickets() {
      const { blobs } = await client.list({ prefix: TICKETS_PREFIX });
      const tickets = await Promise.all(
        blobs.map((b) => client.get(b.key, { type: 'json' })),
      );
      return tickets.filter(isTicket);
    },

    async getTicket(id) {
      const ticket = await client.get(ticketKey(id), { type: 'json' });
      return isTicket(ticket) ? ticket : null;
    },

    async saveTicket(ticket) {
      await client.setJSON(ticketKey(ticket.id), ticket);
      return ticket;
    },

    async readSessions() {
      const { blobs } = await client.list({ prefix: SESSIONS_PREFIX });
      const entries = await Promise.all(
        blobs.map((b) => client.get(b.key, { type: 'json' })),
      );
      return entries
        .filter((e) => e && typeof e === 'object')
        .sort((a, b) => String(a.resolvedAt || '').localeCompare(String(b.resolvedAt || '')));
    },

    async appendSession(entry) {
      const key = sessionKey(entry);
      if (entry && entry.ticketId) {
        const existing = await client.get(key, { type: 'json' });
        if (existing && (existing.scope || 'hosted') === (entry.scope || 'hosted')) return existing;
      }
      await client.setJSON(key, entry);
      return entry;
    },

    // Test/support helper: replace the whole session log.
    async writeSessions(entries) {
      const { blobs } = await client.list({ prefix: SESSIONS_PREFIX });
      await Promise.all(blobs.map((b) => client.delete(b.key)));
      await Promise.all(entries.map((e) => client.setJSON(sessionKey(e), e)));
    },
  };
}

module.exports = { createBlobStore, STORE_NAME, TICKETS_PREFIX, SESSIONS_PREFIX };
