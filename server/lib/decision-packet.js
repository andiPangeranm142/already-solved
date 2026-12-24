// Decision packet artifacts: one whole JSON file per resolution, stored
// in Meko with artifact_put and read back with artifact_get. Memory is
// the searchable fix; the packet is the complete evidence file behind
// it: ticket, matches considered, draft, trace, and verification.
'use strict';

const crypto = require('crypto');

function packetFilename(ticketId) {
  return 'decision-packet-' + String(ticketId || 'ticket').replace(/[^A-Za-z0-9_-]/g, '_') + '.json';
}

function buildDecisionPacket({ ticket, resolution, scope, storedAt, sourcePacketHash }) {
  const packet = {
    kind: 'already-solved-decision-packet',
    scope: scope || ticket.scope || 'hosted',
    ticket: {
      id: ticket.id,
      agentId: ticket.agentId,
      title: ticket.title,
      customer: ticket.customer,
      channel: ticket.channel,
      description: ticket.description,
      createdAt: ticket.createdAt,
    },
    matchesConsidered: (ticket.matches || []).map((m) => ({
      memoryId: m.memoryId,
      title: m.title,
      relevance: typeof m.score === 'number' ? m.score : null,
      evidenceRank: typeof m.rankScore === 'number' ? m.rankScore : null,
      source: m.source || 'memory',
      weak: !(typeof m.score === 'number' && m.score >= 0.5),
      verifiedFix: m.verifiedFix !== false,
      canApply: m.canApply !== false,
      artifactHash: m.artifactHash || (m.metadata && m.metadata.artifactHash) || null,
    })),
    appliedMemoryId: ticket.appliedMemoryId || null,
    approval: ticket.approval || null,
    searchMetrics: ticket.searchMetrics || null,
    draftReply: ticket.draftReply || null,
    replySent: Boolean(ticket.replySent),
    resolution: {
      outcome: resolution.outcome,
      diagnosis: resolution.diagnosis,
      fix: resolution.fix,
      verification: resolution.verification,
      fromMemory: Boolean(resolution.fromMemory),
      handleMinutes: resolution.handleMinutes,
      minutesSaved: resolution.minutesSaved,
      resolvedAt: resolution.resolvedAt,
      agentId: resolution.agentId,
      agentName: resolution.agentName,
    },
    trace: ticket.trace || [],
    storedAt: storedAt || resolution.resolvedAt,
  };
  if (sourcePacketHash) packet.sourcePacketHash = sourcePacketHash;
  const content = JSON.stringify(packet, null, 2) + '\n';
  return {
    packet,
    content,
    filename: packetFilename(ticket.id),
    contentType: 'application/json',
    contentHash: crypto.createHash('sha256').update(content).digest('hex'),
  };
}

function parseDecisionPacket(content) {
  let packet;
  try { packet = JSON.parse(content); } catch { return null; }
  if (!packet || packet.kind !== 'already-solved-decision-packet') return null;
  if (!packet.ticket || typeof packet.ticket.id !== 'string') return null;
  if (!packet.resolution || typeof packet.resolution.fix !== 'string') return null;
  return packet;
}

module.exports = { buildDecisionPacket, parseDecisionPacket, packetFilename };
