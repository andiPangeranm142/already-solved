// Per-session sandbox isolation. The browser sends a random session id
// in a header; the server stores only its SHA-256 hash on tickets and
// session entries, so a leaked ticket record never reveals the id that
// owns it. Hosted evidence tickets carry no owner hash and are
// read-only to the public.
'use strict';

const crypto = require('crypto');

const SANDBOX_HEADER = 'x-sandbox-session';
const SESSION_PATTERN = /^[A-Za-z0-9_-]{16,80}$/;

function sandboxContext(req, getHeader) {
  const raw = getHeader(req, SANDBOX_HEADER);
  if (typeof raw !== 'string' || !SESSION_PATTERN.test(raw)) return null;
  return { ownerHash: crypto.createHash('sha256').update(raw).digest('hex') };
}

function ticketScope(ticket) {
  return ticket && ticket.scope === 'sandbox' ? 'sandbox' : 'hosted';
}

function ownsSandboxTicket(ticket, context) {
  return ticketScope(ticket) === 'sandbox' && Boolean(context)
    && ticket.sandboxOwnerHash === context.ownerHash;
}

function sessionScope(entry) {
  return entry && entry.scope === 'sandbox' ? 'sandbox' : 'hosted';
}

module.exports = { SANDBOX_HEADER, sandboxContext, ticketScope, ownsSandboxTicket, sessionScope };
