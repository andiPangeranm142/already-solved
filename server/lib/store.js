// Local JSON store — already-solved
// Tickets and the session log live in plain JSON files under data/ (gitignored).
// Meko is the memory layer; these files are the desk's own working state:
// the ticket queue, each ticket's trace, and the resolution log the
// dashboard metrics are computed from. Writes go through a temp file +
// rename so a crash cannot leave a half-written file behind.
//
// This is the LOCAL store only. On Netlify the ticket store is the shared
// Netlify Blobs store (server/lib/blob-store.js), chosen by
// server/lib/ticket-store.js — the file store is what local dev and the
// tests use. Both stores share the same async method surface so the
// handlers in server/index.js do not care which backend is live.
'use strict';

const fs = require('fs');
const path = require('path');

function createStore(dataDir) {
  const dir = dataDir || path.join(__dirname, '..', '..', 'data');
  const ticketsFile = path.join(dir, 'tickets.json');
  const sessionsFile = path.join(dir, 'sessions.json');

  function ensureDir() {
    fs.mkdirSync(dir, { recursive: true });
  }

  function readJson(file, fallback) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return fallback;
    }
  }

  function writeJson(file, value) {
    ensureDir();
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, file);
  }

  return {
    backend: 'file',
    dataDir: dir,

    async listTickets() {
      const tickets = readJson(ticketsFile, []);
      return Array.isArray(tickets) ? tickets : [];
    },

    async getTicket(id) {
      return (await this.listTickets()).find((t) => t.id === id) || null;
    },

    async saveTicket(ticket) {
      const tickets = await this.listTickets();
      const index = tickets.findIndex((t) => t.id === ticket.id);
      if (index >= 0) tickets[index] = ticket;
      else tickets.push(ticket);
      writeJson(ticketsFile, tickets);
      return ticket;
    },

    async readSessions() {
      const sessions = readJson(sessionsFile, []);
      return Array.isArray(sessions) ? sessions : [];
    },

    async appendSession(entry) {
      const sessions = await this.readSessions();
      // One session entry per ticket: a retried resolve must not count
      // the same ticket twice in the dashboard metrics.
      const existingIndex = entry && entry.ticketId ? sessions.findIndex((s) => s.ticketId === entry.ticketId) : -1;
      if (existingIndex >= 0) {
        // Same ticket, same scope: a retry. Same ticket promoted from
        // sandbox to hosted: replace so hosted metrics count it once.
        if ((sessions[existingIndex].scope || 'hosted') === (entry.scope || 'hosted')) return sessions[existingIndex];
        sessions[existingIndex] = entry;
      } else {
        sessions.push(entry);
      }
      writeJson(sessionsFile, sessions);
      return entry;
    },

    // Test/support helper: replace the whole session log.
    async writeSessions(entries) {
      writeJson(sessionsFile, entries);
    },
  };
}

module.exports = { createStore };
