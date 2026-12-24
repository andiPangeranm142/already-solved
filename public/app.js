// already-solved frontend: vanilla JS, no framework.
// Every button does something; every Meko failure names the problem and
// the recovery action. Demo memories are labelled "Demo data".
'use strict';

const $ = (id) => document.getElementById(id);
const state = {
  view: 'queue',
  tickets: [],
  ticketsFailed: false,
  selectedId: null,
  selectedTicket: null,
  memories: [],
  metrics: null,
  health: null,
  busy: {},
  memoriesDirty: false,
  resolveFormTicketId: null,
  resolveFormAppliedId: null,
  currentAgent: 'raka',
  scope: 'sandbox',
  sandboxMetrics: null,
  weakOverrideId: null,
  agents: [
    { id: 'raka', name: 'Raka', role: 'Support agent', focus: 'Billing, checkout and account issues' },
    { id: 'maya', name: 'Maya', role: 'Support agent', focus: 'Technical issues, sync and integrations' },
  ],
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function timeAgo(iso) {
  if (!iso) return '';
  const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return Math.floor(seconds / 60) + ' min ago';
  if (seconds < 86400) return Math.floor(seconds / 3600) + ' h ago';
  return Math.floor(seconds / 86400) + ' d ago';
}

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => { toast.hidden = true; }, 4000);
}

function sandboxSessionId() {
  let id = null;
  try { id = sessionStorage.getItem('already-solved-sandbox-session'); } catch { id = null; }
  if (!id || !/^[A-Za-z0-9_-]{16,80}$/.test(id)) {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    id = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    try { sessionStorage.setItem('already-solved-sandbox-session', id); } catch { /* private mode: keep it for this page load */ }
  }
  return id;
}
const SANDBOX_SESSION = sandboxSessionId();

async function api(path, options) {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'x-sandbox-session': SANDBOX_SESSION, ...((options && options.headers) || {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = body.error || {};
    const message = err.message || ('Request failed (HTTP ' + res.status + ').');
    const error = new Error(message);
    error.recovery = err.recovery || 'Try again.';
    error.code = err.code || 'ERROR';
    throw error;
  }
  return body;
}

function setBusy(key, button, busyLabel) {
  const btn = button;
  if (!btn) return;
  if (state.busy[key]) return true;
  state.busy[key] = true;
  btn.disabled = true;
  btn.dataset.label = btn.textContent;
  btn.innerHTML = '<span class="spinner" aria-hidden="true"></span> ' + escapeHtml(busyLabel || 'Working…');
  return false;
}

function clearBusy(key, button, successLabel, success) {
  const btn = button;
  state.busy[key] = false;
  if (!btn) return;
  const resolvedLocked = state.selectedTicket && state.selectedTicket.status === 'resolved'
    && ['resolveBtn', 'searchBtn', 'sendReplyBtn', 'saveDraftBtn', 'agentResolveBtn'].includes(btn.id);
  btn.disabled = !!resolvedLocked;
  if (successLabel) {
    btn.textContent = successLabel;
    btn.classList.add(success === false ? 'btn-error' : 'btn-success');
    setTimeout(() => {
      btn.textContent = btn.dataset.label || '';
      btn.classList.remove('btn-success', 'btn-error');
      if (state.selectedTicket && state.selectedTicket.status === 'resolved'
        && ['resolveBtn', 'searchBtn', 'sendReplyBtn', 'saveDraftBtn', 'agentResolveBtn'].includes(btn.id)) {
        btn.disabled = true;
      }
    }, 2000);
  } else {
    btn.textContent = btn.dataset.label || '';
  }
}

// --- Health ---------------------------------------------------------------

async function loadHealth() {
  try {
    state.health = await api('/api/health');
  } catch (err) {
    state.health = { meko: 'unreachable', mekoError: err.message, mekoRecovery: err.recovery };
  }
  const dot = $('healthDot');
  if (!state.health) return;
  if (state.health.meko === 'connected') {
    dot.textContent = 'Memory connected';
    dot.className = 'health-dot ok';
  } else if (state.health.meko === 'not-configured') {
    dot.textContent = 'Memory not configured';
    dot.className = 'health-dot bad';
  } else {
    dot.textContent = 'Memory unreachable';
    dot.className = 'health-dot bad';
    dot.title = (state.health.mekoError || 'Memory is unreachable.') + ' ' + (state.health.mekoRecovery || '');
  }
}

// --- Agents -----------------------------------------------------------------
// Two desk agents share one Meko datapack. The switcher changes whose
// queue is shown and who new tickets belong to; it never changes the
// memory both agents read from and write to.

function agentName(agentId) {
  const found = state.agents.find((a) => a.id === agentId);
  return found ? found.name : agentId || 'Raka';
}

async function loadAgents() {
  try {
    const data = await api('/api/agents');
    if (Array.isArray(data.agents) && data.agents.length > 0) state.agents = data.agents;
  } catch {
    // The hardcoded fallback in state.agents covers a failed fetch.
  }
  renderAgentSwitcher();
}

function renderAgentSwitcher() {
  document.querySelectorAll('#agentSwitcher [data-agent-id]').forEach((btn) => {
    const active = btn.dataset.agentId === state.currentAgent;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function switchAgent(agentId) {
  if (!state.agents.some((a) => a.id === agentId) || agentId === state.currentAgent) return;
  state.currentAgent = agentId;
  state.selectedId = null;
  state.selectedTicket = null;
  state.resolveFormTicketId = null;
  state.resolveFormAppliedId = null;
  $('ticketEmpty').hidden = false;
  $('ticketDetail').hidden = true;
  renderAgentSwitcher();
  loadTickets();
  showToast('Now working as ' + agentName(agentId) + '. Queue shows ' + agentName(agentId) + '’s tickets; memory is shared with the whole team.');
}

function renderScopeSwitcher() {
  document.querySelectorAll('#scopeSwitcher [data-scope]').forEach((btn) => {
    const active = btn.dataset.scope === state.scope;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  $('scopeNote').textContent = state.scope === 'sandbox'
    ? 'Sandbox tickets, replies, and resolutions stay in your session. They do not change hosted evidence, hosted metrics, or shared memory.'
    : 'Hosted evidence is the real tester proof. It is read-only here so visitors cannot change the numbers or the queue.';
  $('newTicketBtn').disabled = state.scope !== 'sandbox';
  $('newTicketBtn').textContent = state.scope === 'sandbox' ? 'New ticket' : 'New ticket in sandbox';
}

function switchScope(scope) {
  if (!['sandbox', 'hosted'].includes(scope)) return;
  if (scope !== state.scope) {
    state.scope = scope;
    state.selectedId = null;
    state.selectedTicket = null;
    state.resolveFormTicketId = null;
    state.resolveFormAppliedId = null;
    $('ticketEmpty').hidden = false;
    $('ticketDetail').hidden = true;
  }
  renderScopeSwitcher();
  loadTickets();
}

// --- Queue ------------------------------------------------------------------

async function loadTickets() {
  const list = $('ticketList');
  list.innerHTML = '<li class="list-loading">Loading tickets…</li>';
  try {
    const data = await api('/api/tickets?agent=' + encodeURIComponent(state.currentAgent) + '&scope=' + encodeURIComponent(state.scope));
    state.tickets = data.tickets || [];
    state.ticketsFailed = false;
    renderTicketList();
  } catch (err) {
    state.ticketsFailed = true;
    list.innerHTML = '<li class="list-error">Could not load the queue. ' + escapeHtml(err.message) + ' ' + escapeHtml(err.recovery || '') + ' <button class="retry-link" type="button" data-action="reload-tickets">Try again</button></li>';
  }
}

function renderTicketList() {
  const list = $('ticketList');
  if (state.tickets.length === 0) {
    list.innerHTML = '<li class="list-empty">' + (state.scope === 'sandbox'
      ? 'No sandbox tickets yet. Open a new ticket and work it here without touching hosted evidence.'
      : 'No hosted evidence tickets for this agent yet.') + '</li>';
    return;
  }
  list.innerHTML = state.tickets.map((t) => {
    const failed = (t.trace || []).some((s) => s.step === 'conversation-failed');
    return '<li><button type="button" class="ticket-row' + (t.id === state.selectedId ? ' is-selected' : '') + '" data-ticket-id="' + escapeHtml(t.id) + '">' +
      '<span class="ticket-row-title">' + escapeHtml(t.title) + '</span>' +
      '<span class="ticket-row-meta">' + escapeHtml(t.customer) + ' · ' + escapeHtml(t.channel) + ' · ' + escapeHtml(timeAgo(t.createdAt)) + '</span>' +
      '<span class="ticket-row-status ' + (t.status === 'resolved' ? 'resolved' : 'open') + '">' + (t.status === 'resolved' ? 'Resolved' : 'Open') + (t.resolution && t.resolution.fromMemory ? ' · from memory' : '') + (t.approval ? ' · approval ' + t.approval.status : '') + ' · ' + (t.scope === 'sandbox' ? 'Sandbox' : 'Hosted evidence') + '</span>' +
      (failed ? '<span class="ticket-row-failed">Context search needs a retry. Open the ticket and press Search memory and knowledge.</span>' : '') +
      '</button></li>';
  }).join('');
}

let selectTicketSeq = 0;
async function selectTicket(id) {
  const seq = ++selectTicketSeq;
  state.selectedId = id;
  state.weakOverrideId = null;
  renderTicketList();
  $('ticketEmpty').hidden = true;
  $('ticketDetail').hidden = false;
  $('ticketTitle').textContent = 'Loading ticket…';
  try {
    const data = await api('/api/tickets/' + encodeURIComponent(id));
    if (seq !== selectTicketSeq) return;
    state.selectedTicket = data.ticket;
    renderTicketDetail();
    if (window.innerWidth < 900) {
      $('ticketDetail').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  } catch (err) {
    if (seq !== selectTicketSeq) return;
    $('ticketTitle').textContent = 'Could not open this ticket';
    $('ticketDesc').textContent = err.message + ' ' + (err.recovery || '');
  }
}

function renderTicketDetail() {
  const t = state.selectedTicket;
  if (!t) return;
  $('ticketAgent').textContent = 'Agent ' + agentName(t.agentId);
  $('ticketChannel').textContent = t.channel;
  $('ticketCustomer').textContent = t.customer;
  $('ticketAge').textContent = timeAgo(t.createdAt);
  $('ticketTitle').textContent = t.title;
  $('ticketDesc').textContent = t.description;
  const status = $('ticketStatus');
  status.textContent = t.status === 'resolved' ? 'Resolved' : 'Open';
  status.className = 'status-pill' + (t.status === 'resolved' ? ' resolved' : '');
  const stamp = $('ticketStamp');
  stamp.hidden = !(t.status === 'resolved' && t.resolution && t.resolution.fromMemory);
  const readOnly = t.scope === 'hosted' || t.readOnly;
  $('ticketScopeBanner').textContent = t.scope === 'sandbox'
    ? 'Your sandbox session. Working this ticket cannot change hosted evidence, hosted metrics, or shared memory.'
    : 'Hosted evidence. This real tester ticket is read-only in the public demo.';
  $('ticketScopeBanner').className = 'scope-banner ' + (t.scope === 'sandbox' ? 'sandbox' : 'hosted');
  $('resolveScopeNote').textContent = t.scope === 'sandbox'
    ? 'Resolving sends the fix to the approval queue. Only an approved fix becomes searchable shared learning in your sandbox. Hosted evidence and shared memory stay unchanged.'
    : 'Hosted resolutions wait for operator approval before they enter shared memory. Hosted evidence here is read-only.';
  $('searchBtn').disabled = readOnly || t.status === 'resolved';
  $('sendReplyBtn').disabled = readOnly || t.status === 'resolved';
  $('saveDraftBtn').disabled = readOnly || t.status === 'resolved';
  $('resolveBtn').disabled = readOnly || t.status === 'resolved';
  $('agentResolveBtn').disabled = readOnly || t.status === 'resolved';
  $('agentStatus').textContent = t.scope === 'hosted' ? 'Hosted read-only' : (t.agentRun ? t.agentRun.status : 'Sandbox only');
  $('agentNote').textContent = t.scope === 'hosted' ? 'Hosted evidence is read-only. Open My sandbox to let the agent resolve your own ticket into human approval.' : 'The agent searches memory, product knowledge, and past conversations first. It applies only a verified fix at relevance 0.50 or higher, drafts the reply, and sends the resolution to human approval. Weak context escalates to a person. When no model is configured on the server, the deterministic fallback runs and is labelled as not an LLM.';
  $('agentResult').textContent = t.agentRun ? (t.agentRun.status === 'escalated' ? 'Agent escalated to a human. ' + (t.agentRun.reason || '') : 'Agent resolved from memory and sent the fix to human approval. Mode: ' + t.agentRun.mode + (t.agentRun.mode === 'deterministic-fallback' ? ', not an LLM.' : '.')) : '';
  const packetHash = t.resolution && t.resolution.artifactHash;
  $('packetBtn').hidden = !packetHash;
  $('packetBtn').dataset.artifactHash = packetHash || '';
  if (t.status === 'resolved' && t.promoted) {
    $('resolveNote').textContent = 'Promoted to shared knowledge.';
    $('resolveNote').className = 'field-note ok';
  } else {
    $('resolveNote').textContent = '';
    $('resolveNote').className = 'field-note';
  }
  renderConflicts(t);
  renderMatches(t);
  renderApproval(t);
  renderDraft(t);
  renderResolveForm(t);
  renderTrace(t);
  stopConversationPolling();
  $('conversationLog').hidden = true;
  $('conversationBtn').textContent = 'Conversation log';
}

// --- Conflict detection -----------------------------------------------------
// When two stored resolutions disagree on the same issue, the search
// returns a conflict group and the desk asks which fix stands instead
// of silently taking the top score. "Use this fix" applies that fix and
// records the choice on the trace; "Not a conflict" dismisses the group
// for this ticket. The server decides what counts as a conflict (see
// server/lib/conflicts.js); the frontend only renders what it is told.

function renderConflicts(t) {
  const box = $('conflictsList');
  const groups = (t.conflicts || []).filter((g) => g && Array.isArray(g.members) && g.members.length > 1);
  if (groups.length === 0) { box.innerHTML = ''; return; }
  box.innerHTML = groups.map((g) => {
    const options = g.members.map((m) => {
      const storedBy = m.storedByAgent;
      const applied = t.appliedMemoryId === m.memoryId;
      const match = (t.matches || []).find((entry) => entry.memoryId === m.memoryId) || m;
      return '<div class="conflict-option' + (applied ? ' is-applied' : '') + '">' +
        '<p class="conflict-fix">' + escapeHtml(m.fix || 'No fix text stored.') + '</p>' +
        '<p class="match-meta">' + (storedBy ? 'Stored by ' + escapeHtml(storedBy.name) + ' · ' : '') + 'relevance ' + (m.score === null ? 'n/a' : m.score.toFixed(2)) + (typeof match.rankScore === 'number' ? ' · evidence rank ' + match.rankScore.toFixed(2) : '') + (m.createdAt ? ' · stored ' + escapeHtml(formatTime(m.createdAt)) : '') + '</p>' +
        learningBadges(match) +
        '<p class="match-meta">Memory <code>' + escapeHtml(m.memoryId) + '</code></p>' +
        (applied ? '<p class="match-applied">Applied to the draft reply.</p>' : '') +
        ((t.status === 'resolved' || t.scope === 'hosted') ? '' : '<button class="btn btn-primary btn-small" type="button" data-action="resolve-conflict" data-conflict-id="' + escapeHtml(g.id) + '" data-memory-id="' + escapeHtml(m.memoryId) + '"' + (applied ? ' disabled' : '') + '>' + (applied ? 'Fix applied' : 'Use this fix') + '</button>') +
        '</div>';
    }).join('');
    return '<section class="conflict-panel" aria-label="Conflicting fixes">' +
      '<h4>Two stored fixes disagree</h4>' +
      '<p class="conflict-note">Both fixes claim to solve this issue, but they say different things. Pick the one that stands; the other is set aside on the trace. If they are not really about the same issue, dismiss the group.</p>' +
      '<div class="conflict-options">' + options + '</div>' +
      ((t.status === 'resolved' || t.scope === 'hosted') ? '' : '<button class="btn btn-secondary btn-small" type="button" data-action="dismiss-conflict" data-conflict-id="' + escapeHtml(g.id) + '">Not a conflict</button>') +
      '</section>';
  }).join('');
}

async function resolveConflict(conflictId, memoryId, button) {
  const t = state.selectedTicket;
  if (!t) return;
  if (setBusy('resolve-conflict', button, 'Applying fix…')) return;
  try {
    const data = await api('/api/tickets/' + encodeURIComponent(t.id) + '/resolve-conflict', { method: 'POST', body: JSON.stringify({ conflictId, memoryId }) });
    state.selectedTicket = data.ticket;
    renderTicketDetail();
    $('draftText').focus({ preventScroll: true });
    showToast('Conflict resolved. The draft uses the fix you picked.');
    clearBusy('resolve-conflict', button, 'Fix applied', true);
  } catch (err) {
    showToast('Could not resolve the conflict. ' + err.message + ' ' + (err.recovery || ''));
    clearBusy('resolve-conflict', button, 'Could not apply. Try again.', false);
  }
}

async function dismissConflict(conflictId, button) {
  const t = state.selectedTicket;
  if (!t) return;
  if (setBusy('dismiss-conflict', button, 'Dismissing…')) return;
  try {
    const data = await api('/api/tickets/' + encodeURIComponent(t.id) + '/dismiss-conflict', { method: 'POST', body: JSON.stringify({ conflictId }) });
    state.selectedTicket = data.ticket;
    renderTicketDetail();
    showToast('Conflict dismissed. It will not be shown again on this ticket.');
    clearBusy('dismiss-conflict', button, 'Dismissed', true);
  } catch (err) {
    showToast('Could not dismiss the conflict. ' + err.message + ' ' + (err.recovery || ''));
    clearBusy('dismiss-conflict', button, 'Could not dismiss. Try again.', false);
  }
}

function learningBadges(m) {
  const learning = m.learning || {};
  const badges = [];
  if (m.source === 'knowledge-doc') badges.push('<span class="learning-badge knowledge">Product knowledge, not a verified fix</span>');
  if (m.source === 'conversation') badges.push('<span class="learning-badge knowledge">Past conversation, not a verified fix</span>');
  if (m.source === 'memory') badges.push('<span class="learning-badge">Verified stored fix</span>');
  if (m.source === 'knowledge' || m.promoted) badges.push('<span class="learning-badge knowledge">Shared knowledge fix</span>');
  if (learning.provenReuse > 0) badges.push('<span class="learning-badge">Proven reuse ×' + learning.provenReuse + '</span>');
  if (learning.conflictKept > 0) badges.push('<span class="learning-badge">Kept in conflict ×' + learning.conflictKept + '</span>');
  if (learning.conflictSetAside > 0) badges.push('<span class="learning-badge warn">Set aside in conflict ×' + learning.conflictSetAside + '</span>');
  if (learning.adjustment) {
    badges.push('<span class="learning-badge">Rank ' + (learning.adjustment > 0 ? '+' : '') + learning.adjustment.toFixed(2) + '</span>');
  }
  return badges.length ? '<p class="learning-badges">' + badges.join(' ') + '</p>' : '';
}

// Confidence gate for presenting a match as ready to apply. Real
// tester evidence: a useful match scored 0.66, a wrong match scored
// 0.35, and the conflict relevance gate already uses 0.5. Matches
// below the gate stay readable for audit, but they are labelled weak
// and never offered with the primary Apply action.
const MATCH_CONFIDENCE_THRESHOLD = 0.5;

function renderMatches(t) {
  const box = $('matchesList');
  const note = $('matchesNote');
  if (!t.matches || t.matches.length === 0) {
    const searched = (t.trace || []).some((s) => s.step === 'memory-search');
    note.textContent = searched
      ? 'Context search ran across memory, product knowledge, and past conversations and found no verified past fix. Solve it fresh and send the fix to approval.'
      : 'No past fix matches this ticket yet. Press “Search memory and knowledge” to look, or solve it fresh.';
    box.innerHTML = '<p class="matches-empty">' + (searched
      ? 'No stored fix matches this ticket. Solve it fresh; after human approval it becomes shared learning for the next agent.'
      : 'Search memory and knowledge to look for a past fix, or solve this ticket fresh.') + '</p>';
    return;
  }
  const verified = t.matches.filter((m) => m.canApply !== false);
  const contextOnly = t.matches.length - verified.length;
  const strong = verified.filter((m) => m.score !== null && m.score >= MATCH_CONFIDENCE_THRESHOLD);
  const weak = verified.length - strong.length;
  note.textContent = strong.length === 0
    ? 'No verified fix is strong enough to apply. Weak fixes, product knowledge, and past conversations are reading context only. Solve this ticket as a new issue and send the fix to approval.'
    : strong.length + ' past fix' + (strong.length === 1 ? '' : 'es') + ' strong enough to apply' + (weak > 0 ? ', plus ' + weak + ' weak match' + (weak === 1 ? '' : 'es') + ' below the ' + MATCH_CONFIDENCE_THRESHOLD.toFixed(2) + ' confidence gate shown for reading only' : '') + '. Relevance shows the match; evidence rank adds only measured reuse and conflict outcomes.' + (contextOnly > 0 ? ' ' + contextOnly + ' product knowledge or conversation passage' + (contextOnly === 1 ? '' : 's') + ' shown below as reading context, never as an applyable fix.' : '') + (t.searchMetrics ? ' Retrieved context is about ' + t.searchMetrics.retrievedContextTokens + ' estimated tokens.' : '');
  box.innerHTML = t.matches.map((m) => {
    const isWeak = m.canApply !== false && (m.score === null || m.score < MATCH_CONFIDENCE_THRESHOLD);
    const demo = m.metadata && m.metadata.demo;
    const applied = t.appliedMemoryId === m.memoryId;
    const storedBy = m.storedByAgent;
    const crossAgent = m.crossAgent === true;
    return '<article class="match-card' + (applied ? ' is-applied' : '') + (isWeak && !applied ? ' is-weak' : '') + '">' +
      '<h4>' + escapeHtml(m.title) + ' ' + (demo ? '<span class="demo-badge">Demo data</span>' : '') + (m.source === 'sandbox' ? ' <span class="demo-badge">Your sandbox</span>' : '') + (isWeak ? ' <span class="weak-badge">Weak match</span>' : '') + '</h4>' +
      '<p><span class="match-score' + (isWeak ? ' low' : '') + '">relevance ' + (m.score === null ? 'n/a' : m.score.toFixed(2)) + '</span>' + (typeof m.rankScore === 'number' ? ' <span class="match-rank">evidence rank ' + m.rankScore.toFixed(2) + '</span>' : '') + (isWeak ? ' - below the ' + MATCH_CONFIDENCE_THRESHOLD.toFixed(2) + ' confidence gate. Read it if useful, but do not apply it unless the symptoms truly match.' : '') + '</p>' +
      learningBadges(m) +
      (storedBy ? '<p class="match-stored-by">Stored by ' + escapeHtml(storedBy.name) + (crossAgent ? ' <span class="cross-agent-badge">Cross-agent reuse</span>' : '') + '</p>' : '') +
      (crossAgent ? '<p class="match-cross-note">This fix was stored by another agent. Applying it reuses shared team memory.</p>' : '') +
      '<p class="match-fix">' + escapeHtml(m.trace.fix || m.text.slice(0, 280)) + '</p>' +
      '<p class="match-meta">' + (m.source === 'sandbox' ? 'Approved sandbox resolution' : m.source === 'knowledge-doc' ? 'Product knowledge document' : m.source === 'conversation' ? 'Past conversation' : 'Memory') + ' <code>' + escapeHtml(m.memoryId) + '</code>' + (m.createdAt ? ' · stored ' + escapeHtml(formatTime(m.createdAt)) : '') + (m.artifactHash ? ' · decision packet <code>' + escapeHtml(m.artifactHash.slice(0, 12)) + '…</code>' : '') + '</p>' +
      (applied ? '<p class="match-applied">Applied to the draft reply.</p>' : '') +
      (isWeak && !applied && t.status !== 'resolved' && state.weakOverrideId === m.memoryId
        ? '<div class="weak-override" role="alert"><p><strong>Override a weak match?</strong> Relevance ' + (m.score === null ? 'n/a' : m.score.toFixed(2)) + ' is below the ' + MATCH_CONFIDENCE_THRESHOLD.toFixed(2) + ' gate. Only continue if the symptoms truly match. The override and its score will be recorded on the decision trace.</p><div class="match-actions"><button class="btn btn-primary btn-small" type="button" data-action="confirm-weak-override" data-memory-id="' + escapeHtml(m.memoryId) + '">Yes, apply this weak match</button><button class="btn btn-secondary btn-small" type="button" data-action="cancel-weak-override">Cancel</button></div></div>'
        : '<div class="match-actions">' +
        ((t.status === 'resolved' || t.scope === 'hosted' || m.canApply === false) ? '' : '<button class="btn ' + (isWeak && !applied ? 'btn-secondary' : 'btn-primary') + ' btn-small" type="button" data-action="' + (isWeak && !applied ? 'request-weak-override' : 'apply') + '" data-memory-id="' + escapeHtml(m.memoryId) + '"' + (applied ? ' disabled' : '') + '>' + (applied ? 'Fix applied' : (isWeak ? 'Apply anyway' : 'Apply this fix')) + '</button>') +
        '<button class="btn btn-secondary btn-small" type="button" data-action="open-memory" data-memory-id="' + escapeHtml(m.memoryId) + '">' + (m.canApply === false ? 'Read passage' : 'Open trace') + '</button>' +
        (m.artifactHash ? '<button class="btn btn-secondary btn-small" type="button" data-action="open-packet" data-artifact-hash="' + escapeHtml(m.artifactHash) + '">Open decision packet</button>' : '') +
      '</div>') +
      '</article>';
  }).join('');
}

function renderDraft(t) {
  $('draftText').value = t.draftReply || '';
  $('draftText').disabled = t.status === 'resolved' || t.scope === 'hosted';
  $('draftState').textContent = t.replySent ? 'Reply sent ' + timeAgo(t.replySentAt) + '.' : (t.draftReply ? 'Draft ready.' : 'No draft yet.');
  $('draftState').className = 'draft-state' + (t.replySent ? ' ok' : '');
  $('draftNote').textContent = '';
  $('draftNote').className = 'field-note';
}

function renderResolveForm(t) {
  const applied = t.appliedMemoryId && (t.matches || []).find((m) => m.memoryId === t.appliedMemoryId);
  const appliedId = applied ? applied.memoryId : null;
  // Reset whenever the ticket or the applied fix changes, so one
  // ticket's fix can never leak into the next ticket's form. Manual
  // edits survive re-renders of the same ticket with the same fix.
  if (state.resolveFormTicketId !== t.id || state.resolveFormAppliedId !== appliedId || t.status === 'resolved') {
    const source = t.status === 'resolved' && t.resolution
      ? t.resolution
      : applied
        ? { diagnosis: applied.trace.diagnosis, fix: applied.trace.fix, verification: applied.trace.verification, outcome: '' }
        : { diagnosis: '', fix: '', verification: '', outcome: '' };
    $('resolveDiagnosis').value = source.diagnosis || '';
    $('resolveFix').value = source.fix || '';
    $('resolveVerification').value = source.verification || '';
    $('resolveOutcome').value = source.outcome || 'Resolved.';
    $('resolveFixError').hidden = true;
    $('resolveFix').removeAttribute('aria-invalid');
    state.resolveFormTicketId = t.id;
    state.resolveFormAppliedId = appliedId;
  }
  $('resolveDiagnosis').disabled = t.status === 'resolved' || t.scope === 'hosted';
  $('resolveFix').disabled = t.status === 'resolved' || t.scope === 'hosted';
  $('resolveVerification').disabled = t.status === 'resolved' || t.scope === 'hosted';
  $('resolveOutcome').disabled = t.status === 'resolved' || t.scope === 'hosted';
}

const TRACE_LABELS = {
  intake: 'Ticket opened',
  conversation: 'Trace conversation opened',
  'conversation-failed': 'Conversation failed',
  'memory-search': 'Memory search',
    'agent-started': 'Agent started',
    'agent-injection-guard': 'Injection guard',
    'agent-escalated': 'Agent escalated',
    'agent-resolved': 'Agent resolved',
  'fix-applied': 'Fix applied',
  'weak-match-override': 'Weak match override',
  'approval-pending': 'Approval queue',
  'approval-approved': 'Human approved',
  'approval-edited': 'Edited and approved',
  'approval-rejected': 'Human rejected',
  'cross-agent-reuse': 'Fix reused across agents',
  'conflict-resolved': 'Conflict resolved',
  'conflict-dismissed': 'Conflict dismissed',
  'draft-edited': 'Draft edited',
  'reply-sent': 'Reply sent',
  'resolution-stored': 'Resolution stored',
  'memory-promoted': 'Memory promoted',
  'memory-corrected': 'Memory corrected',
  sandbox: 'Sandbox session',
  'decision-packet-stored': 'Decision packet stored',
  'evidence-promoted': 'Promoted to hosted evidence',
};

function renderTrace(t) {
  const spine = $('traceSpine');
  const trace = t.trace || [];
  if (trace.length === 0) {
    spine.innerHTML = '<li><p class="spine-empty">No trace yet. The trace appears as the agent works.</p></li>';
    return;
  }
  spine.innerHTML = trace.map((s, i) => {
    const cls = s.step === 'memory-search' || s.step === 'fix-applied' ? 'memory'
      : s.step === 'resolution-stored' || s.step === 'memory-promoted' ? 'stored'
      : s.step === 'conversation-failed' ? 'failed' : '';
    const label = TRACE_LABELS[s.step] || s.step;
    return '<li class="' + cls + '">' +
      '<p class="spine-step">' + escapeHtml(label) + ' <span class="spine-time">' + escapeHtml(formatTime(s.at)) + '</span></p>' +
      '<p class="spine-detail">' + escapeHtml(s.detail) + (s.mekoId ? ' <code>' + escapeHtml(s.mekoId) + '</code>' : '') + '</p>' +
      '</li>';
  }).join('');
  // Stagger the spine animation through CSSOM, not an inline style
  // attribute, so the Content-Security-Policy needs no 'unsafe-inline'.
  [...spine.children].forEach((li, i) => li.style.setProperty('--spine-i', i));
}

// --- Ticket actions ---------------------------------------------------------

async function runSearch() {
  const t = state.selectedTicket;
  if (!t) return;
  const btn = $('searchBtn');
  if (setBusy('search', btn, 'Searching memory…')) return;
  $('matchesNote').textContent = 'Searching shared memory…';
  $('matchesList').innerHTML = '<p class="list-loading">Searching memory…</p>';
  try {
    const data = await api('/api/tickets/' + encodeURIComponent(t.id) + '/search', { method: 'POST', body: '{}' });
    state.selectedTicket = data.ticket;
    renderTicketDetail();
    if (data.matches.length === 0) {
      showToast('No past fix matches this ticket yet.');
    } else {
      showToast(data.matches.length + ' past fix' + (data.matches.length === 1 ? '' : 'es') + ' found.');
    }
    clearBusy('search', btn);
  } catch (err) {
    $('matchesList').innerHTML = '<p class="matches-error">Memory search failed: ' + escapeHtml(err.message) + ' ' + escapeHtml(err.recovery || '') + ' <button class="retry-link" type="button" data-action="search-again">Try again</button></p>';
    clearBusy('search', btn, null);
    showToast('Memory search failed. ' + (err.recovery || ''));
  }
}

async function applyMatch(memoryId, button, weakOverride) {
  const t = state.selectedTicket;
  if (!t) return;
  if (setBusy('apply', button, 'Applying fix…')) return;
  try {
    const data = await api('/api/tickets/' + encodeURIComponent(t.id) + '/apply', { method: 'POST', body: JSON.stringify({ memoryId, weakOverride: weakOverride === true }) });
    state.selectedTicket = data.ticket;
    state.weakOverrideId = null;
    renderTicketDetail();
    $('draftText').focus({ preventScroll: true });
    showToast(weakOverride ? 'Weak match override applied and recorded on the trace.' : 'Fix applied to the draft reply.');
    clearBusy('apply', button, 'Fix applied', true);
  } catch (err) {
    showToast('Could not apply the fix. ' + err.message + ' ' + (err.recovery || ''));
    clearBusy('apply', button, 'Could not apply. Try again.', false);
  }
}

async function saveDraft() {
  const t = state.selectedTicket;
  if (!t) return;
  const btn = $('saveDraftBtn');
  if (setBusy('draft', btn, 'Saving…')) return;
  try {
    const data = await api('/api/tickets/' + encodeURIComponent(t.id) + '/draft', { method: 'POST', body: JSON.stringify({ text: $('draftText').value }) });
    state.selectedTicket = data.ticket;
    renderTicketDetail();
    $('draftNote').textContent = 'Draft saved.';
    $('draftNote').className = 'field-note ok';
    clearBusy('draft', btn, 'Draft saved', true);
  } catch (err) {
    $('draftNote').textContent = err.message + ' ' + (err.recovery || '');
    $('draftNote').className = 'field-note err';
    clearBusy('draft', btn, null);
  }
}

async function sendReply() {
  const t = state.selectedTicket;
  if (!t) return;
  const btn = $('sendReplyBtn');
  if (!$('draftText').value.trim()) {
    $('draftNote').textContent = 'There is no draft reply to send yet. Apply a past fix or write a reply first.';
    $('draftNote').className = 'field-note err';
    $('draftText').focus();
    return;
  }
  if (setBusy('send', btn, 'Sending…')) return;
  try {
    // Save edits first, but only when the draft actually changed.
    if ($('draftText').value !== (t.draftReply || '')) {
      await api('/api/tickets/' + encodeURIComponent(t.id) + '/draft', { method: 'POST', body: JSON.stringify({ text: $('draftText').value }) });
    }
    const data = await api('/api/tickets/' + encodeURIComponent(t.id) + '/send-reply', { method: 'POST', body: '{}' });
    state.selectedTicket = data.ticket;
    renderTicketDetail();
    $('draftNote').textContent = t.scope === 'sandbox' ? 'Reply sent inside your sandbox session and kept on this ticket.' : 'Reply sent to ' + t.customer + ' and logged to the Meko conversation.';
    $('draftNote').className = 'field-note ok';
    clearBusy('send', btn, 'Reply sent', true);
  } catch (err) {
    $('draftNote').textContent = err.message + ' ' + (err.recovery || '');
    $('draftNote').className = 'field-note err';
    clearBusy('send', btn, 'Could not send. Try again.', false);
  }
}

async function resolveTicket() {
  const t = state.selectedTicket;
  if (!t) return;
  const fix = $('resolveFix').value.trim();
  if (!fix) {
    $('resolveFixError').hidden = false;
    $('resolveFix').setAttribute('aria-invalid', 'true');
    $('resolveFix').focus();
    return;
  }
  $('resolveFixError').hidden = true;
  $('resolveFix').removeAttribute('aria-invalid');
  const btn = $('resolveBtn');
  if (setBusy('resolve', btn, 'Storing resolution…')) return;
  try {
    const data = await api('/api/tickets/' + encodeURIComponent(t.id) + '/resolve', {
      method: 'POST',
      body: JSON.stringify({
        diagnosis: $('resolveDiagnosis').value,
        fix,
        verification: $('resolveVerification').value,
        outcome: $('resolveOutcome').value,
      }),
    });
    state.selectedTicket = data.ticket;
    state.metrics = data.metrics;
    state.memoriesDirty = true;
    renderTicketDetail();
    await loadTickets();
    await loadMetrics();
    $('resolveNote').textContent = data.ticket.scope === 'sandbox'
      ? 'Resolved in your sandbox. Decision packet artifact ' + String(data.ticket.resolution.artifactHash || '').slice(0, 12) + '… stored in Meko. Hosted evidence unchanged.'
      : 'Resolution stored in Meko. Memory ' + (data.ticket.resolution.memoryId || '') + '. Decision packet artifact stored.';
    $('resolveNote').className = 'field-note ok';
    showToast('Resolved and sent to the approval queue. It is not shared learning yet.');
    clearBusy('resolve', btn, 'Sent to approval', true);
  } catch (err) {
    $('resolveNote').textContent = err.message + ' ' + (err.recovery || '');
    $('resolveNote').className = 'field-note err';
    clearBusy('resolve', btn, 'Could not store. Try again.', false);
  }
}

// --- Conversation log -------------------------------------------------------
// Meko writes a sent turn asynchronously (~25-35s), so opening the log
// right after sending shows an empty log on the first fetch. The log
// therefore polls every 5s (max 45s) until the turn appears, with a
// visible waiting state and a manual Refresh button. Polling stops when
// the log is closed or the ticket changes.
let convPollTimer = null;
let convPollStartedAt = 0;

function stopConversationPolling() {
  if (convPollTimer) { clearTimeout(convPollTimer); convPollTimer = null; }
}

async function fetchConversationMessages(ticketId) {
  const data = await api('/api/tickets/' + encodeURIComponent(ticketId) + '/conversation');
  return data.messages || [];
}

function renderConversationTurns(messages) {
  return messages.map((m) => {
    const input = m.input || m.user || '';
    const output = m.output || m.assistant || '';
    const reasoning = m.reasoning || '';
    return '<dl class="conversation-turn">' +
      '<dt>Customer</dt><dd>' + escapeHtml(input) + '</dd>' +
      '<dt>Agent</dt><dd>' + escapeHtml(output) + '</dd>' +
      (reasoning ? '<dt>Why</dt><dd class="reasoning">' + escapeHtml(reasoning) + '</dd>' : '') +
      '</dl>';
  }).join('');
}

function renderConversationLog(messages, waiting) {
  const log = $('conversationLog');
  let body = '<div class="conversation-log-head"><h4>Conversation log</h4>' +
    '<button class="btn btn-secondary btn-small" type="button" data-action="refresh-conversation">Refresh</button></div>';
  if (messages.length > 0) {
    body += renderConversationTurns(messages);
  } else if (waiting) {
    body += '<p class="spine-empty" id="conversationWaiting">Waiting for Meko to write the turn… Meko writes conversation turns in the background, so a turn can take about 30 seconds to show up here. This log checks again every 5 seconds for up to 45 seconds.</p>';
  } else {
    body += '<p class="spine-empty">No messages in this ticket’s Meko conversation yet. Messages appear when a reply is sent. Meko writes them in the background, so a turn can take about 30 seconds to show up here. Press Refresh to check again.</p>';
  }
  log.innerHTML = body;
}

function renderConversationError(err) {
  $('conversationLog').innerHTML = '<h4>Conversation log</h4><p class="spine-error">Could not load the conversation: ' + escapeHtml(err.message) + ' ' + escapeHtml(err.recovery || '') + '</p>';
}

// Poll until the sent turn appears (max 45s from the first poll). The
// first tick runs 5s after the log opened empty; each tick re-reads the
// conversation and stops as soon as a message is there.
function scheduleConversationPoll(ticketId) {
  stopConversationPolling();
  convPollStartedAt = Date.now();
  const tick = async () => {
    convPollTimer = null;
    if ($('conversationLog').hidden) return;
    try {
      const messages = await fetchConversationMessages(ticketId);
      if ($('conversationLog').hidden) return;
      if (messages.length > 0) { renderConversationLog(messages, false); return; }
    } catch (err) {
      renderConversationError(err);
      return;
    }
    if (Date.now() - convPollStartedAt < 45000) {
      renderConversationLog([], true);
      convPollTimer = setTimeout(tick, 5000);
    } else {
      // Poll cap reached: the turn may still be on its way. Leave the
      // log open with the Refresh button so the agent can check again.
      renderConversationLog([], false);
    }
  };
  convPollTimer = setTimeout(tick, 5000);
}

async function refreshConversationLog() {
  const t = state.selectedTicket;
  if (!t) return;
  stopConversationPolling();
  try {
    const messages = await fetchConversationMessages(t.id);
    if (messages.length > 0) {
      renderConversationLog(messages, false);
    } else if (t.replySent) {
      renderConversationLog([], true);
      scheduleConversationPoll(t.id);
    } else {
      renderConversationLog([], false);
    }
  } catch (err) {
    renderConversationError(err);
  }
}

async function toggleConversationLog() {
  const t = state.selectedTicket;
  if (!t) return;
  const log = $('conversationLog');
  const btn = $('conversationBtn');
  if (!log.hidden) { stopConversationPolling(); log.hidden = true; btn.textContent = 'Conversation log'; return; }
  btn.disabled = true;
  btn.textContent = 'Loading…';
  log.hidden = false;
  try {
    const messages = await fetchConversationMessages(t.id);
    if (messages.length > 0) {
      renderConversationLog(messages, false);
    } else if (t.replySent) {
      renderConversationLog([], true);
      scheduleConversationPoll(t.id);
    } else {
      renderConversationLog([], false);
    }
    btn.textContent = 'Hide conversation log';
  } catch (err) {
    renderConversationError(err);
    btn.textContent = 'Hide conversation log';
  } finally {
    btn.disabled = false;
  }
}

function renderApproval(t) {
  const panel = $('approvalPanel');
  if (!t.approval) { panel.hidden = true; return; }
  panel.hidden = false;
  $('approvalStatus').textContent = t.approval.status;
  $('approvalStatus').className = 'status-pill' + (t.approval.status === 'approved' ? ' resolved' : '');
  const actions = $('approvalActions');
  if (t.approval.status === 'pending' && t.scope === 'sandbox') {
    actions.hidden = false;
    $('approvalNote').textContent = 'This fix is waiting for human review. It is not searchable shared learning and does not move metrics yet. Review it as the support lead for your sandbox.';
    if (document.activeElement !== $('approvalFix')) $('approvalFix').value = t.resolution ? t.resolution.fix : '';
  } else {
    actions.hidden = true;
    $('approvalNote').textContent = t.approval.status === 'approved'
      ? 'Approved by ' + (t.approval.reviewerRole || 'a human reviewer') + (t.approval.edited ? ' after an edit' : '') + '. This fix is searchable shared learning and counted in metrics.'
      : t.approval.status === 'rejected'
        ? 'Rejected in human review. The customer resolution stands, but this fix is not searchable and never moved metrics.'
        : 'Waiting for operator approval. Hosted approval is operator-only and read-only here.';
  }
}


async function runAgentResolve() {
  const t = state.selectedTicket;
  if (!t) return;
  const btn = $('agentResolveBtn');
  if (setBusy('agent-resolve', btn, 'Agent working…')) return;
  try {
    const data = await api('/api/tickets/' + encodeURIComponent(t.id) + '/agent-resolve', { method: 'POST', body: '{}' });
    state.selectedTicket = data.ticket;
    state.metrics = data.metrics || state.metrics;
    renderTicketDetail();
    await loadTickets();
    await loadMetrics();
    showToast(data.agentRun && data.agentRun.status === 'escalated'
      ? 'Agent escalated to a human. No weak fix was applied.'
      : 'Agent resolved the ticket and sent the fix to human approval.');
    clearBusy('agent-resolve', btn, data.agentRun && data.agentRun.status === 'escalated' ? 'Escalated to human' : 'Sent to approval', true);
  } catch (err) {
    $('agentResult').textContent = 'Agent could not finish. ' + err.message + ' ' + (err.recovery || '');
    $('agentResult').className = 'field-note err';
    showToast('Agent could not finish. ' + (err.recovery || err.message));
    clearBusy('agent-resolve', btn, 'Try agent again', false);
  }
}

async function reviewApproval(action) {
  const t = state.selectedTicket;
  if (!t) return;
  const body = { action, note: $('approvalNoteInput').value.trim() };
  if (action === 'edit-approve') {
    body.fix = $('approvalFix').value.trim();
    body.diagnosis = t.resolution ? t.resolution.diagnosis : '';
    body.verification = t.resolution ? t.resolution.verification : '';
    body.outcome = t.resolution ? t.resolution.outcome : 'Resolved.';
    if (!body.fix) { showToast('Add the edited fix before approving.'); return; }
  }
  for (const id of ['approveBtn', 'editApproveBtn', 'rejectBtn']) $(id).disabled = true;
  try {
    const data = await api('/api/tickets/' + encodeURIComponent(t.id) + '/approval', { method: 'POST', body: JSON.stringify(body) });
    state.selectedTicket = data.ticket;
    state.memoriesDirty = true;
    renderTicketDetail();
    await loadTickets();
    await loadMetrics();
    showToast(action === 'reject' ? 'Fix rejected. It will not become shared learning.' : 'Fix approved. It is now searchable shared learning.');
  } catch (err) {
    showToast('Review failed. ' + err.message + ' ' + (err.recovery || ''));
  } finally {
    for (const id of ['approveBtn', 'editApproveBtn', 'rejectBtn']) $(id).disabled = false;
  }
}

// --- Dashboard ----------------------------------------------------------------

async function loadMetrics() {
  try {
    const [data, sandbox] = await Promise.all([
      api('/api/metrics?scope=hosted'),
      api('/api/metrics?scope=sandbox').catch(() => null),
    ]);
    state.metrics = data;
    state.sandboxMetrics = sandbox;
    renderMetrics(data);
    renderSandboxMetrics(sandbox);
    renderComparison(data, sandbox);
    const total = data.memories ? data.memories.totalMemories : null;
    $('memoryCount').textContent = total === null ? '- memories' : total + (total === 1 ? ' memory' : ' memories');
  } catch (err) {
    $('reuseRateValue').textContent = '-';
    $('reuseRateDetail').textContent = '';
    $('dashboardError').hidden = false;
    $('dashboardError').textContent = 'Numbers could not be computed: ' + err.message + ' ' + (err.recovery || '');
  }
}

function renderSandboxMetrics(data) {
  if (!data) return;
  $('sandboxTotalResolved').textContent = String(data.totalResolved);
  $('sandboxMemoryResolved').textContent = String(data.memoryResolved);
  $('sandboxReuseRate').textContent = data.reuseRatePercent + '%';
  $('sandboxArtifactPackets').textContent = String(data.artifactPackets || 0);
  $('sandboxMetricsNote').textContent = data.totalResolved === 0
    ? 'No sandbox resolutions yet. Resolve a sandbox ticket and its decision packet count will appear here, while hosted proof stays exactly as it was.'
    : 'Sandbox numbers are yours alone: ' + data.memoryResolved + ' of ' + data.totalResolved + ' sandbox tickets solved from memory, ' + data.minutesSaved + ' minutes saved in sandbox. Hosted proof above did not move.';
}

function renderComparison(data, sandbox) {
  const rows = [];
  const fmt = (v, suffix) => v === null || v === undefined ? 'n/a' : String(v) + (suffix || '');
  const group = (label, g) => {
    if (!g) return;
    rows.push('<div class="metric-row"><span class="metric-name">' + label + ' count</span><span class="metric-value">' + g.count + '</span></div>');
    rows.push('<div class="metric-row"><span class="metric-name">' + label + ' average handle</span><span class="metric-value">' + fmt(g.avgHandleMinutes, ' min') + '</span></div>');
    rows.push('<div class="metric-row"><span class="metric-name">' + label + ' average recorded steps</span><span class="metric-value">' + fmt(g.avgSteps) + ' (' + g.stepsMeasured + ' measured)</span></div>');
    rows.push('<div class="metric-row"><span class="metric-name">' + label + ' average retrieved context tokens</span><span class="metric-value">' + fmt(g.avgContextTokens) + ' (' + g.contextTokensMeasured + ' measured)</span></div>');
    rows.push('<div class="metric-row"><span class="metric-name">' + label + ' answer consistency</span><span class="metric-value">' + fmt(g.avgConsistency) + ' (' + g.consistencyMeasured + ' measured)</span></div>');
  };
  if (data && data.comparison) { group('Hosted first-time', data.comparison.firstTime); group('Hosted repeat', data.comparison.repeat); }
  if (sandbox && sandbox.comparison) { group('Your sandbox first-time', sandbox.comparison.firstTime); group('Your sandbox repeat', sandbox.comparison.repeat); }
  $('comparisonRows').innerHTML = rows.join('');
  const a = sandbox && sandbox.approval ? sandbox.approval : null;
  $('approvalQueueNote').textContent = a ? 'Your sandbox approval queue: ' + a.pending + ' pending, ' + a.approved + ' approved, ' + a.rejected + ' rejected. Only approved fixes are searchable or counted.' : '';
  const bench = data && data.benchmark ? data.benchmark : null;
  if (bench) {
    const mf = bench.memoryFirst;
    const base = bench.baselineNoMemory;
    $('benchmarkRows').innerHTML = [
      ['Labelled cases', bench.cases + ' (' + bench.repeatCases + ' repeat, ' + bench.novelCases + ' novel, ' + bench.injectionCases + ' injection)'],
      ['Memory-first correct', mf.correct + ' of ' + mf.cases + ' (' + Math.round(mf.accuracy * 100) + '%)'],
      ['No-memory baseline correct', base.correct + ' of ' + base.cases + ' (' + Math.round(base.accuracy * 100) + '%)'],
      ['Memory-first resolved to approval', String(mf.resolvedPendingApproval)],
      ['Baseline resolved to approval', String(base.resolvedPendingApproval)],
      ['Wrong fixes held by approval', mf.wrongFixes + ' (' + Math.round(mf.wrongFixRate * 100) + '%)'],
      ['Average steps, memory-first / baseline', mf.avgSteps + ' / ' + base.avgSteps],
      ['Average retrieved context tokens', String(mf.avgRetrievedContextTokens)],
      ['Answer consistency on repeat cases', mf.avgConsistency === null ? 'n/a' : String(mf.avgConsistency) + ' (' + mf.consistencyMeasured + ' measured)'],
    ].map(([name, value]) => '<div class="metric-row"><span class="metric-name">' + escapeHtml(name) + '</span><span class="metric-value">' + escapeHtml(value) + '</span></div>').join('');
    $('benchmarkNote').textContent = bench.corpus.retrieval + ' ' + bench.corpus.gate + ' ' + bench.corpus.tokens + ' ' + bench.corpus.runtime + ' ' + bench.corpus.separation;
  }
  $('agentPostgresNote').textContent = data && data.agent ? 'Agent resolver: ' + data.agent.gate + ' ' + data.agent.fallback + ' Model configured on this server: ' + (data.agent.modelConfigured ? 'yes' : 'no') + '. Direct Postgres: ' + (data.postgres ? data.postgres.note : '') : '';
  $('knowledgeNote').textContent = data && data.knowledge ? 'Product knowledge: ' + data.knowledge.productDocumentsInRepo + ' runbook documents in the repo. ' + data.knowledge.ingestion + ' Passages are labelled in search and cannot be applied as verified fixes.' : '';
}

function renderMetrics(data) {
  $('dashboardError').hidden = true;
  $('reuseRateValue').textContent = data.reuseRatePercent + '%';
  if (data.totalResolved === 0) {
    $('reuseRateDetail').textContent = 'No resolved tickets yet.';
    $('dashboardNote').textContent = 'Resolve your first ticket to see the reuse rate move. Resolutions solved from memory count toward the rate; fresh solves count toward the total.';
  } else {
    $('reuseRateDetail').textContent = data.memoryResolved + ' of ' + data.totalResolved + ' resolved tickets were solved from memory.';
    $('dashboardNote').textContent = 'Baseline handle time is ' + data.baselineMinutes + ' minutes per ticket. Minutes saved counts only tickets solved from memory, and never goes below zero for a single ticket.';
  }
  $('metricMemoryResolved').textContent = String(data.memoryResolved);
  $('metricTotalResolved').textContent = String(data.totalResolved);
  $('metricMinutesSaved').textContent = String(data.minutesSaved);
  $('metricAvgHandle').textContent = data.avgHandleMinutes === null ? '-' : data.avgHandleMinutes + ' min';
  $('metricProvenReuse').textContent = data.learning ? String(data.learning.provenReuseEvents) : '-';
  $('metricConflictDecisions').textContent = data.learning ? String(data.learning.conflictDecisions) : '-';
  $('metricArtifactPackets').textContent = String(data.artifactPackets || 0);
  if (data.memories) {
    $('metricStoredResolutions').textContent = String(data.memories.memories);
    $('metricMemories').textContent = String(data.memories.totalMemories);
    $('metricPromoted').textContent = String(data.memories.promotedMemories);
    const autoNotes = Math.max(0, data.memories.regularMemories - data.memories.memories);
    $('memoryCountNote').textContent = 'Memory counts, read from Meko: raw records total ' + data.memories.totalMemories + ' = ' + data.memories.memories + ' stored resolutions shown in the Memories tab + ' + autoNotes + ' Meko auto note' + (autoNotes === 1 ? '' : 's') + ' from conversation turns + ' + data.memories.promotedRecords + ' promoted record' + (data.memories.promotedRecords === 1 ? '' : 's') + '. A promoted record is a hidden Meko record, not automatically a stored resolution. The promoted count above includes only stored resolutions promoted to shared knowledge, so it can read ' + data.memories.promotedMemories + ' while the raw total still includes ' + data.memories.promotedRecords + ' promoted record' + (data.memories.promotedRecords === 1 ? '' : 's') + '. Resolving one ticket can raise the raw total by more than one, because Meko also stores an auto note.';
  } else if (data.mekoError) {
    $('metricStoredResolutions').textContent = 'unavailable';
    $('metricMemories').textContent = 'unavailable';
    $('metricPromoted').textContent = 'unavailable';
    $('memoryCountNote').textContent = '';
    $('dashboardError').hidden = false;
    $('dashboardError').textContent = 'Memory counts could not be read: ' + data.mekoError.message + ' ' + (data.mekoError.recovery || '');
  } else {
    $('metricStoredResolutions').textContent = '-';
    $('metricMemories').textContent = '-';
    $('metricPromoted').textContent = '-';
    $('memoryCountNote').textContent = '';
  }
}

// --- Memories -----------------------------------------------------------------

// forceRefresh=true bypasses the server-side list cache (the manual
// Refresh button, or the first view after a resolve stored a memory);
// a plain view switch reads the cache when it is fresh.
async function loadMemories(forceRefresh) {
  const box = $('memoriesList');
  box.innerHTML = '<p class="list-loading">Loading memories…</p>';
  try {
    const data = await api('/api/memories' + (forceRefresh ? '?refresh=1' : ''));
    state.memoriesDirty = false;
    state.memories = data.memories || [];
    state.memoriesTruncated = !!data.truncated;
    renderMemories();
    const total = data.rawTotal != null ? data.rawTotal : data.total;
    $('memoryCount').textContent = total + (total === 1 ? ' memory' : ' memories');
  } catch (err) {
    box.innerHTML = '<p class="list-error">Memories could not be read: ' + escapeHtml(err.message) + ' ' + escapeHtml(err.recovery || '') + ' <button class="retry-link" type="button" data-action="reload-memories">Try again</button></p>';
  }
}

function renderMemories() {
  const box = $('memoriesList');
  if (state.memories.length === 0) {
    box.innerHTML = '<p class="matches-empty">No memories yet. Resolve your first ticket and it will be stored here with its trace, ready for the next time this issue comes back.</p>';
    return;
  }
  const truncationNote = state.memoriesTruncated
    ? '<p class="list-error">Only the first page of stored resolutions is shown. The datapack has more records than this demo list loads.</p>'
    : '';
  box.innerHTML = truncationNote + state.memories.map((m) => {
    const demo = m.metadata && m.metadata.demo;
    const storedBy = m.storedByAgent;
    return '<article class="memory-item">' +
      '<h3>' + escapeHtml(m.trace.title || 'Stored resolution') + ' ' + (demo ? '<span class="demo-badge">Demo data</span>' : '') + (m.promoted ? ' <span class="demo-badge">Promoted</span>' : '') + '</h3>' +
      '<p class="match-fix">' + escapeHtml(m.trace.fix || m.text.slice(0, 280)) + '</p>' +
      (storedBy ? '<p class="match-stored-by">Stored by ' + escapeHtml(storedBy.name) + '</p>' : '') +
      '<p class="match-meta"><span>Memory <code>' + escapeHtml(m.id) + '</code></span>' + (m.createdAt ? '<span>stored ' + escapeHtml(formatTime(m.createdAt)) + '</span>' : '') + (m.metadata && m.metadata.customer ? '<span>' + escapeHtml(m.metadata.customer) + '</span>' : '') + '</p>' +
      '<div class="match-actions"><button class="btn btn-secondary btn-small" type="button" data-action="open-memory" data-memory-id="' + escapeHtml(m.id) + '">Open trace</button>' +
      (m.metadata && m.metadata.artifactHash ? '<button class="btn btn-secondary btn-small" type="button" data-action="open-packet" data-artifact-hash="' + escapeHtml(m.metadata.artifactHash) + '">Open decision packet</button>' : '') + '</div>' +
      '</article>';
  }).join('');
}

let openMemoryId = null;
let dialogReturnFocus = null;

function openDialog(id, focusId) {
  dialogReturnFocus = document.activeElement;
  $(id).hidden = false;
  const target = focusId ? $(focusId) : $(id).querySelector('button, input, select, textarea');
  if (target) target.focus();
}

function closeDialog(id) {
  $(id).hidden = true;
  if (dialogReturnFocus && document.contains(dialogReturnFocus)) dialogReturnFocus.focus();
  dialogReturnFocus = null;
}

function openMemoryDialog(memoryId) {
  const memory = state.memories.find((m) => m.id === memoryId)
    || (state.selectedTicket && (state.selectedTicket.matches || []).find((m) => m.memoryId === memoryId));
  const trace = memory ? (memory.trace || {}) : {};
  const text = memory ? (memory.text || '') : '';
  const title = trace.title || 'Stored resolution';
  openMemoryId = memoryId;
  $('memoryDialogTitle').textContent = title;
  $('memoryDialogMeta').innerHTML = 'Memory <code>' + escapeHtml(memoryId) + '</code>' +
    (memory && memory.metadata && memory.metadata.demo ? ' · <span class="demo-badge">Demo data</span>' : '') +
    (memory && memory.promoted ? ' · <span class="demo-badge">Promoted</span>' : '');
  const fields = [['Symptoms', trace.symptoms], ['Diagnosis', trace.diagnosis], ['Fix applied', trace.fix], ['Verification', trace.verification], ['Outcome', trace.outcome]];
  $('memoryTraceFields').innerHTML = fields.map(([label, value]) =>
    '<dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(value || '-') + '</dd>').join('');
  $('memoryEditText').value = text;
  const packetHash = (memory && memory.artifactHash) || (memory && memory.metadata && memory.metadata.artifactHash) || '';
  $('memoryPacketBtn').hidden = !packetHash;
  $('memoryPacketBtn').dataset.artifactHash = packetHash;
  $('memoryEditError').hidden = true;
  $('memoryEditNote').textContent = '';
  openDialog('memoryDialog', 'closeMemoryBtn');
}

async function openPacketDialog(hash) {
  if (!hash) return;
  $('packetDialogTitle').textContent = 'Decision packet';
  $('packetDialogMeta').textContent = 'Reading the artifact back from Meko…';
  $('packetFields').innerHTML = '';
  $('packetJson').value = '';
  $('packetError').hidden = true;
  openDialog('packetDialog', 'closePacketBtn');
  try {
    const data = await api('/api/artifacts/' + encodeURIComponent(hash));
    const packet = data.packet;
    $('packetDialogTitle').textContent = packet.ticket.title || 'Decision packet';
    $('packetDialogMeta').innerHTML = 'Artifact <code>' + escapeHtml(data.artifact.contentHash) + '</code> · ' + escapeHtml(data.artifact.filename || '') + ' · ' + data.artifact.sizeBytes + ' bytes · scope ' + escapeHtml(packet.scope);
    const fields = [
      ['Ticket', packet.ticket.title],
      ['Customer', packet.ticket.customer],
      ['Matches considered', String((packet.matchesConsidered || []).length)],
      ['Applied memory', packet.appliedMemoryId || 'None, solved fresh'],
      ['Diagnosis', packet.resolution.diagnosis],
      ['Fix applied', packet.resolution.fix],
      ['Verification', packet.resolution.verification],
      ['Outcome', packet.resolution.outcome],
    ];
    $('packetFields').innerHTML = fields.map(([label, value]) => '<dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(value || '-') + '</dd>').join('');
    $('packetJson').value = JSON.stringify(packet, null, 2);
  } catch (err) {
    $('packetDialogMeta').textContent = '';
    $('packetError').hidden = false;
    $('packetError').textContent = err.message + ' ' + (err.recovery || '');
  }
}

// --- New ticket -----------------------------------------------------------------

function openNewTicket() {
  if (state.scope !== 'sandbox') switchScope('sandbox');
  openDialog('newTicketDialog', 'newTitle');
  $('newTitleError').hidden = true;
  $('newDescriptionError').hidden = true;
  $('newTicketError').hidden = true;
}

function closeNewTicket() {
  closeDialog('newTicketDialog');
}

async function createTicket(event) {
  event.preventDefault();
  const title = $('newTitle').value.trim();
  const description = $('newDescription').value.trim();
  let valid = true;
  if (!title) { $('newTitleError').hidden = false; $('newTitle').setAttribute('aria-invalid', 'true'); valid = false; } else { $('newTitleError').hidden = true; $('newTitle').removeAttribute('aria-invalid'); }
  if (!description) { $('newDescriptionError').hidden = false; $('newDescription').setAttribute('aria-invalid', 'true'); valid = false; } else { $('newDescriptionError').hidden = true; $('newDescription').removeAttribute('aria-invalid'); }
  if (!valid) return;
  const btn = $('createTicketBtn');
  if (setBusy('create', btn, 'Creating ticket…')) return;
  try {
    const data = await api('/api/tickets', {
      method: 'POST',
      body: JSON.stringify({
        title,
        agentId: state.currentAgent,
        customer: $('newCustomer').value.trim(),
        channel: $('newChannel').value,
        description,
      }),
    });
    closeNewTicket();
    $('newTicketForm').reset();
    await loadTickets();
    await selectTicket(data.ticket.id);
    showToast('Ticket created. Searching memory…');
    clearBusy('create', btn);
    await runSearch();
  } catch (err) {
    $('newTicketError').hidden = false;
    $('newTicketError').textContent = err.message + ' ' + (err.recovery || '');
    clearBusy('create', btn, null);
  }
}

// --- Views ----------------------------------------------------------------------

function switchView(view) {
  state.view = view;
  document.querySelectorAll('.tab').forEach((tab) => {
    const active = tab.dataset.view === view;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.view').forEach((section) => {
    section.hidden = section.id !== 'view-' + view;
  });
  if (view === 'queue' && state.ticketsFailed) loadTickets();
  if (view === 'dashboard') loadMetrics();
  if (view === 'memories') loadMemories(state.memoriesDirty);
}

// --- Wiring -----------------------------------------------------------------------

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action], [data-ticket-id], [data-view], [data-agent-id], [data-scope]');
  if (!target) return;
  if (target.dataset.scope) { switchScope(target.dataset.scope); return; }
  if (target.dataset.agentId) { switchAgent(target.dataset.agentId); return; }
  if (target.dataset.view) { switchView(target.dataset.view); return; }
  if (target.dataset.ticketId) { selectTicket(target.dataset.ticketId); return; }
  const action = target.dataset.action;
  if (action === 'reload-tickets') loadTickets();
  if (action === 'reload-memories') loadMemories();
  if (action === 'refresh-conversation') refreshConversationLog();
  if (action === 'search-again') runSearch();
  if (action === 'apply') applyMatch(target.dataset.memoryId, target, false);
  if (action === 'request-weak-override') { state.weakOverrideId = target.dataset.memoryId; renderMatches(state.selectedTicket); const confirmBtn = document.querySelector('[data-action="confirm-weak-override"]'); if (confirmBtn) confirmBtn.focus(); }
  if (action === 'cancel-weak-override') { state.weakOverrideId = null; renderMatches(state.selectedTicket); }
  if (action === 'confirm-weak-override') applyMatch(target.dataset.memoryId, target, true);
  if (action === 'resolve-conflict') resolveConflict(target.dataset.conflictId, target.dataset.memoryId, target);
  if (action === 'dismiss-conflict') dismissConflict(target.dataset.conflictId, target);
  if (action === 'open-memory') openMemoryDialog(target.dataset.memoryId);
  if (action === 'open-packet') openPacketDialog(target.dataset.artifactHash);
});

$('wordmark').addEventListener('click', (event) => { event.preventDefault(); switchView('queue'); });
$('newTicketBtn').addEventListener('click', openNewTicket);
$('cancelTicketBtn').addEventListener('click', closeNewTicket);
$('newTicketForm').addEventListener('submit', createTicket);
$('newTicketDialog').addEventListener('click', (event) => { if (event.target === $('newTicketDialog')) closeNewTicket(); });
$('searchBtn').addEventListener('click', runSearch);
$('saveDraftBtn').addEventListener('click', saveDraft);
$('sendReplyBtn').addEventListener('click', sendReply);
$('resolveBtn').addEventListener('click', resolveTicket);
$('agentResolveBtn').addEventListener('click', runAgentResolve);
$('approveBtn').addEventListener('click', () => reviewApproval('approve'));
$('editApproveBtn').addEventListener('click', () => reviewApproval('edit-approve'));
$('rejectBtn').addEventListener('click', () => reviewApproval('reject'));
$('conversationBtn').addEventListener('click', toggleConversationLog);
$('refreshMemoriesBtn').addEventListener('click', () => loadMemories(true));
$('closeMemoryBtn').addEventListener('click', () => closeDialog('memoryDialog'));
$('memoryPacketBtn').addEventListener('click', () => { const hash = $('memoryPacketBtn').dataset.artifactHash; closeDialog('memoryDialog'); openPacketDialog(hash); });
$('packetBtn').addEventListener('click', () => openPacketDialog($('packetBtn').dataset.artifactHash));
$('closePacketBtn').addEventListener('click', () => closeDialog('packetDialog'));
$('packetDialog').addEventListener('click', (event) => { if (event.target === $('packetDialog')) closeDialog('packetDialog'); });
$('memoryDialog').addEventListener('click', (event) => { if (event.target === $('memoryDialog')) closeDialog('memoryDialog'); });
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (!$('packetDialog').hidden) closeDialog('packetDialog');
    else if (!$('memoryDialog').hidden) closeDialog('memoryDialog');
    else if (!$('newTicketDialog').hidden) closeDialog('newTicketDialog');
    return;
  }
  if (event.key !== 'Tab') return;
  const open = !$('packetDialog').hidden ? $('packetDialog')
    : !$('memoryDialog').hidden ? $('memoryDialog')
    : !$('newTicketDialog').hidden ? $('newTicketDialog') : null;
  if (!open) return;
  const focusable = [...open.querySelectorAll('button, input, select, textarea, a[href]')]
    .filter((el) => !el.disabled && el.offsetParent !== null);
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
});

// --- Boot -------------------------------------------------------------------------

renderScopeSwitcher();
loadHealth();
loadAgents();
loadTickets();
loadMetrics();

// --- Main menu (hamburger) -------------------------------------------------
// Presentation navigation only. Menu items carry data-view, so the shared
// delegation above performs the same view switch as the tabs.
const menuBtn = $('menuBtn');
const mainMenu = $('mainMenu');
function setMenu(open) {
  mainMenu.hidden = !open;
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
}
menuBtn.addEventListener('click', () => setMenu(mainMenu.hidden));
mainMenu.addEventListener('click', (event) => {
  const item = event.target.closest('.menu-item'); if (item) { switchView(item.dataset.menuView); setMenu(false); }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !mainMenu.hidden) { setMenu(false); menuBtn.focus(); }
});
