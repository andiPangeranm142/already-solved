// Local JSON store — already-solved
// Tickets and the session log live in plain JSON files under data/ (gitignored).
// Meko is the memory layer; these files are the desk's own working state:
// the ticket queue, each ticket's trace, and the resolution log the
// dashboard metrics are computed from. Writes go through a temp file +
// rename so a crash cannot leave a half-written file behind.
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
    dataDir: dir,

    listTickets() {
      const tickets = readJson(ticketsFile, []);
      return Array.isArray(tickets) ? tickets : [];
    },

    getTicket(id) {
      return this.listTickets().find((t) => t.id === id) || null;
    },

    saveTicket(ticket) {
      const tickets = this.listTickets();
      const index = tickets.findIndex((t) => t.id === ticket.id);
      if (index >= 0) tickets[index] = ticket;
      else tickets.push(ticket);
      writeJson(ticketsFile, tickets);
      return ticket;
    },

    readSessions() {
      const sessions = readJson(sessionsFile, []);
      return Array.isArray(sessions) ? sessions : [];
    },

    appendSession(entry) {
      const sessions = this.readSessions();
      sessions.push(entry);
      writeJson(sessionsFile, sessions);
      return entry;
    },

    // Test/support helper: replace the whole session log.
    writeSessions(entries) {
      writeJson(sessionsFile, entries);
    },
  };
}

module.exports = { createStore };
