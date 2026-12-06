// Ticket-store selection — already-solved
// Picks the shared Netlify Blobs store when it is available and the
// local JSON file store otherwise. The choice is explicit in production
// (TICKET_STORE=blobs, set with `netlify env:set`); locally and in tests
// the file store is the default because no Blobs context exists there.
//
//   TICKET_STORE=blobs  -> Blobs, and fail loudly if the Blobs context
//                          is missing (a silent fallback would bring
//                          back the per-instance /tmp bug unnoticed).
//   TICKET_STORE=file   -> local JSON store, always.
//   unset               -> try Blobs, fall back to the file store when
//                          the environment has no Blobs context.
// The store is chosen once at require time: the Meko client and the
// store are both created at require time, and the tests already rely on
// a fresh require per server instance.
'use strict';

const { createStore } = require('./store');
const { createBlobStore, STORE_NAME } = require('./blob-store');

function openBlobStore() {
  const { getStore } = require('@netlify/blobs');
  return createBlobStore(getStore({ name: STORE_NAME, consistency: 'strong' }));
}

function tryBlobStore() {
  try {
    return openBlobStore();
  } catch {
    return null;
  }
}

function createTicketStore({ dataDir } = {}) {
  const mode = process.env.TICKET_STORE || '';
  if (mode === 'file') return createStore(dataDir);
  if (mode === 'blobs') {
    // Strict: the MissingBlobsEnvironmentError propagates, so a
    // misconfigured production deploy fails loudly instead of
    // silently serving per-instance /tmp state.
    return openBlobStore();
  }
  if (mode) {
    throw new Error('Unknown TICKET_STORE value: ' + mode + ' (use "blobs" or "file").');
  }
  // Auto: Blobs when the environment provides it, file store otherwise.
  return tryBlobStore() || createStore(dataDir);
}

module.exports = { createTicketStore, tryBlobStore };
