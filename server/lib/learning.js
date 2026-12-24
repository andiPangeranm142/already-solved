'use strict';

const { tokenize, dice } = require('./conflicts');

// Measured learning signals for search ranking.
//
// The desk learns only from outcomes it can prove in its own records:
// a stored fix that was applied and then resolved a ticket, and a
// conflict decision where a person kept one fix and set another aside.
// The adjustment is small and bounded, so relevance still leads and a
// popular but weak match cannot bury a strong one. Every match carries
// the counts and the adjustment, which keeps the ranking explainable.

const PROVEN_REUSE_STEP = 0.03;
const PROVEN_REUSE_CAP = 0.09;
const CONFLICT_SET_ASIDE_STEP = -0.04;
const CONFLICT_SET_ASIDE_CAP = -0.08;

function emptySignal() {
  return {
    provenReuse: 0,
    conflictKept: 0,
    conflictSetAside: 0,
    conflictDismissed: 0,
    corrections: 0,
  };
}

function signalFor(signals, memoryId) {
  if (!signals.has(memoryId)) signals.set(memoryId, emptySignal());
  return signals.get(memoryId);
}

function buildLearningSignals({ tickets = [], sessions = [] } = {}) {
  const signals = new Map();
  const countedReuseTickets = new Set();
  let decisionCount = 0;

  for (const ticket of Array.isArray(tickets) ? tickets : []) {
    if (!ticket || typeof ticket !== 'object') continue;
    const approved = !ticket.approval || ticket.approval.status === 'approved';
    if (approved && ticket.status === 'resolved' && ticket.appliedMemoryId) {
      signalFor(signals, ticket.appliedMemoryId).provenReuse += 1;
      if (ticket.id) countedReuseTickets.add(ticket.id);
    }
    for (const decision of Array.isArray(ticket.conflictDecisions) ? ticket.conflictDecisions : []) {
      if (!decision || typeof decision !== 'object') continue;
      decisionCount += 1;
      if (decision.type === 'resolved') {
        if (decision.keptMemoryId) signalFor(signals, decision.keptMemoryId).conflictKept += 1;
        for (const memoryId of Array.isArray(decision.setAsideMemoryIds) ? decision.setAsideMemoryIds : []) {
          signalFor(signals, memoryId).conflictSetAside += 1;
        }
      } else if (decision.type === 'dismissed') {
        for (const memoryId of Array.isArray(decision.memberMemoryIds) ? decision.memberMemoryIds : []) {
          signalFor(signals, memoryId).conflictDismissed += 1;
        }
      }
    }
    const correctedMemoryId = ticket.resolution && ticket.resolution.memoryId;
    const corrections = (Array.isArray(ticket.trace) ? ticket.trace : [])
      .filter((step) => step && step.step === 'memory-corrected').length;
    if (correctedMemoryId && corrections > 0) {
      signalFor(signals, correctedMemoryId).corrections += corrections;
    }
  }

  // Sessions written after this learning loop carry appliedMemoryId.
  // They are a fallback for a resolved ticket that is no longer in the
  // ticket list, never a second count for the same ticket.
  for (const session of Array.isArray(sessions) ? sessions : []) {
    if (!session || session.fromMemory !== true || !session.appliedMemoryId) continue;
    if (session.ticketId && countedReuseTickets.has(session.ticketId)) continue;
    signalFor(signals, session.appliedMemoryId).provenReuse += 1;
    if (session.ticketId) countedReuseTickets.add(session.ticketId);
  }

  signals.decisionCount = decisionCount;
  return signals;
}

function learningAdjustment(signal) {
  const s = signal || emptySignal();
  const proven = Math.min(PROVEN_REUSE_CAP, Math.max(0, s.provenReuse || 0) * PROVEN_REUSE_STEP);
  const setAside = Math.max(
    CONFLICT_SET_ASIDE_CAP,
    Math.min(0, (s.conflictSetAside || 0) * CONFLICT_SET_ASIDE_STEP),
  );
  return Math.round((proven + setAside) * 1000) / 1000;
}

function applyLearningToMatches(matches, signals) {
  const ranked = (Array.isArray(matches) ? matches : []).map((match) => {
    const signal = (signals && signals.get(match.memoryId)) || emptySignal();
    const adjustment = learningAdjustment(signal);
    const relevance = typeof match.score === 'number' && Number.isFinite(match.score) ? match.score : 0;
    return {
      ...match,
      rankScore: Math.round((relevance + adjustment) * 1000) / 1000,
      learning: { ...signal, adjustment },
    };
  });
  ranked.sort((a, b) => {
    if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
    return (b.score || 0) - (a.score || 0);
  });
  return ranked;
}

// Promoted knowledge no longer appears in Meko memory_search. The desk
// reads promoted resolutions back from the knowledge list and scores
// them against the ticket issue with the same token method used for
// conflict fingerprints. This is a local text score, labelled as such
// in the match, never presented as a Meko relevance score.
function knowledgeMatchScore(query, memory) {
  const trace = (memory && memory.trace) || {};
  const issueText = [trace.title, trace.symptoms].filter(Boolean).join('. ');
  const score = dice(tokenize(query), tokenize(issueText || (memory && memory.text) || ''));
  return Math.round(score * 1000) / 1000;
}

function summarizeLearning(signals) {
  let provenReuseEvents = 0;
  let memoriesWithProvenReuse = 0;
  let conflictDecisions = 0;
  let memoriesAdjusted = 0;
  for (const signal of signals.values()) {
    provenReuseEvents += signal.provenReuse || 0;
    if ((signal.provenReuse || 0) > 0) memoriesWithProvenReuse += 1;
    conflictDecisions += (signal.conflictKept || 0);
    if (learningAdjustment(signal) !== 0) memoriesAdjusted += 1;
  }
  if (typeof signals.decisionCount === 'number') conflictDecisions = signals.decisionCount;
  return {
    provenReuseEvents,
    memoriesWithProvenReuse,
    conflictDecisions,
    memoriesAdjusted,
    provenReuseStep: PROVEN_REUSE_STEP,
    provenReuseCap: PROVEN_REUSE_CAP,
    conflictSetAsideStep: CONFLICT_SET_ASIDE_STEP,
    conflictSetAsideCap: CONFLICT_SET_ASIDE_CAP,
  };
}

module.exports = {
  PROVEN_REUSE_STEP,
  PROVEN_REUSE_CAP,
  CONFLICT_SET_ASIDE_STEP,
  CONFLICT_SET_ASIDE_CAP,
  buildLearningSignals,
  learningAdjustment,
  applyLearningToMatches,
  knowledgeMatchScore,
  summarizeLearning,
};
