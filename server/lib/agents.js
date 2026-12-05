// Desk agents - already-solved
// The desk runs two agents who share ONE Meko datapack. Each agent has
// its own ticket queue, but both read from and write to the same shared
// memory, so a fix stored by one agent is found and reused by the other.
// That cross-agent reuse is the visible proof of collective memory.
//
// The two desk agents are a product-level identity, not a Meko-level one:
// both agents call Meko through the same client identity (the shared
// datapack is the shared store) and the desk agent is recorded in the
// memory metadata (agentId, agentName) and on the ticket trace, so any
// stored resolution can say who stored it. Splitting the Meko agent_id
// per desk agent was deliberately not done: Meko's agent scoping of
// memory_search is unverified, and a split risks hiding one agent's
// memories from the other, which would break the shared-memory proof.
'use strict';

const AGENTS = [
  {
    id: 'raka',
    name: 'Raka',
    role: 'Support agent',
    focus: 'Billing, checkout and account issues',
  },
  {
    id: 'maya',
    name: 'Maya',
    role: 'Support agent',
    focus: 'Technical issues, sync and integrations',
  },
];

const DEFAULT_AGENT_ID = 'raka';

function getAgent(id) {
  return AGENTS.find((a) => a.id === id) || AGENTS[0];
}

// Unknown or missing agent ids fall back to the default agent instead of
// failing the request: an old ticket predates agents, and a bad id in a
// form should not block intake.
function resolveAgentId(id) {
  return getAgent(typeof id === 'string' ? id.trim().toLowerCase() : '').id;
}

function isValidAgentId(id) {
  return AGENTS.some((a) => a.id === id);
}

// Read the storing agent back out of a Meko memory's metadata. Seeds and
// memories stored before agents existed carry no agent fields and return
// null: unattributed, not misattributed.
function storedByFromMetadata(metadata) {
  if (!metadata || typeof metadata !== 'object') return null;
  if (typeof metadata.agentId !== 'string' || !metadata.agentId) return null;
  const agent = getAgent(metadata.agentId);
  return {
    id: agent.id,
    name: typeof metadata.agentName === 'string' && metadata.agentName ? metadata.agentName : agent.name,
  };
}

module.exports = { AGENTS, DEFAULT_AGENT_ID, getAgent, resolveAgentId, isValidAgentId, storedByFromMetadata };
