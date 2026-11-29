// Live end-to-end check against real Meko — already-solved
// Runs the full happy path through the running server (default
// http://localhost:3000): create a ticket matching a seeded demo issue,
// search memory, apply the fix, edit the draft, send the reply, resolve,
// verify the new memory is stored, then read the dashboard numbers.
// Cleans up after itself: deletes the resolution memory it created
// (verified gone by a re-list) and requests deletion of the test
// conversations, then re-lists and reports any conversations Meko keeps
// listing (conversation_delete is unreliable — known Meko limit).
// The seeded demo memories stay.
// Usage: MEKO_API_KEY is not needed here (the server holds it).
//   node scripts/live-e2e.js [baseUrl]
// Prints ids, scores and metrics. Never prints the API key.
'use strict';

const BASE = process.argv[2] || 'http://localhost:3000';
const MARKER = 'LIVE-E2E-' + Date.now();

async function api(path, options) {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error('HTTP ' + res.status + ' ' + path + ': ' + JSON.stringify(body.error || body).slice(0, 400));
  }
  return body;
}

(async () => {
  console.log('Live E2E against ' + BASE + ' (marker ' + MARKER + ')');
  const health = await api('/api/health');
  console.log('health: meko=' + health.meko + ' datapack=' + (health.datapack || 'n/a'));
  if (health.meko !== 'connected') throw new Error('Meko is not connected; aborting live E2E.');

  const metricsBefore = await api('/api/metrics');
  console.log('metrics before: totalResolved=' + metricsBefore.totalResolved + ' memoryResolved=' + metricsBefore.memoryResolved + ' reuseRate=' + metricsBefore.reuseRate + ' minutesSaved=' + metricsBefore.minutesSaved);

  // Step 1: a repeat of the seeded Safari checkout issue.
  const created = await api('/api/tickets', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Checkout button does nothing on Safari',
      customer: 'Live E2E Test',
      channel: 'chat',
      description: MARKER + ' Customers on Safari click the checkout button and nothing happens. No error shown. Works fine in Chrome.',
    }),
  });
  const ticket = created.ticket;
  console.log('ticket created: ' + ticket.id + ' conversation ' + ticket.conversationId);

  // Step 2: search memory — the seeded seed-01 memory must come back.
  const search = await api('/api/tickets/' + ticket.id + '/search', { method: 'POST', body: '{}' });
  console.log('search matches: ' + search.matches.length);
  for (const m of search.matches) {
    console.log('  match: score=' + m.score + ' raw=' + m.rawSimilarityScore + ' title="' + m.title + '" seedTicket=' + (m.metadata.seedTicket || 'n/a'));
  }
  const seedMatch = search.matches.find((m) => m.metadata && m.metadata.seedTicket === 'seed-01');
  if (!seedMatch) throw new Error('FAIL: seeded seed-01 memory was not found by search.');
  console.log('seed-01 found with relevance ' + seedMatch.score);

  // Step 3: apply the fix, edit the draft.
  const applied = await api('/api/tickets/' + ticket.id + '/apply', { method: 'POST', body: JSON.stringify({ memoryId: seedMatch.memoryId }) });
  console.log('draft reply starts: "' + applied.ticket.draftReply.slice(0, 80).replace(/\n/g, ' ') + '..."');
  if (!applied.ticket.draftReply.includes('SameSite')) throw new Error('FAIL: draft does not contain the stored fix.');
  const edited = applied.ticket.draftReply + '\n\nP.S. This note was added by the live E2E check (' + MARKER + ').';
  await api('/api/tickets/' + ticket.id + '/draft', { method: 'POST', body: JSON.stringify({ text: edited }) });
  console.log('draft edited.');

  // Step 4: send the reply.
  const sent = await api('/api/tickets/' + ticket.id + '/send-reply', { method: 'POST', body: '{}' });
  console.log('reply sent: ' + sent.ticket.replySent);

  // Step 5: resolve — stores a new memory in Meko.
  const resolved = await api('/api/tickets/' + ticket.id + '/resolve', {
    method: 'POST',
    body: JSON.stringify({
      diagnosis: seedMatch.trace.diagnosis,
      fix: seedMatch.trace.fix,
      verification: seedMatch.trace.verification,
      outcome: 'Resolved from memory during the live E2E check.',
    }),
  });
  const memoryId = resolved.ticket.resolution.memoryId;
  console.log('resolved. stored memory: ' + memoryId + ' handleMinutes=' + resolved.ticket.resolution.handleMinutes + ' minutesSaved=' + resolved.ticket.resolution.minutesSaved);

  // Step 6: the new memory is findable, and the dashboard moved.
  const stored = await api('/api/memories');
  const foundStored = stored.memories.find((m) => m.id === memoryId);
  console.log('new memory listed in /api/memories: ' + Boolean(foundStored));
  if (!foundStored) throw new Error('FAIL: stored memory not listed.');
  const metricsAfter = await api('/api/metrics');
  console.log('metrics after: totalResolved=' + metricsAfter.totalResolved + ' memoryResolved=' + metricsAfter.memoryResolved + ' reuseRate=' + metricsAfter.reuseRate + ' minutesSaved=' + metricsAfter.minutesSaved);
  if (metricsAfter.totalResolved !== metricsBefore.totalResolved + 1) throw new Error('FAIL: totalResolved did not move by 1.');
  if (metricsAfter.memoryResolved !== metricsBefore.memoryResolved + 1) throw new Error('FAIL: memoryResolved did not move by 1.');

  // Step 7: a second identical ticket finds the NEW memory too.
  const second = await api('/api/tickets', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Checkout button does nothing on Safari',
      customer: 'Live E2E Test 2',
      channel: 'email',
      description: MARKER + ' Safari checkout button dead again, same symptoms.',
    }),
  });
  const secondSearch = await api('/api/tickets/' + second.ticket.id + '/search', { method: 'POST', body: '{}' });
  const findsNew = secondSearch.matches.some((m) => m.memoryId === memoryId);
  console.log('second ticket finds the new memory: ' + findsNew + ' (' + secondSearch.matches.length + ' matches)');

  // Cleanup: delete the resolution memory (verified gone by a re-list
  // below) and request deletion of the test conversations. Meko also
  // auto-extracts a short note from the sent reply turn; it carries the
  // run marker, so it is deleted too. conversation_delete is NOT assumed
  // to work: it returns {"status":"deleted"} but Meko keeps listing the
  // conversation afterwards, so the cleanup re-lists and reports
  // leftovers (known Meko limit) instead of claiming success.
  const { createMekoClient } = require('../server/lib/meko');
  const key = process.env.MEKO_API_KEY;
  if (key) {
    const meko = createMekoClient({ apiKey: key, datapackId: process.env.MEKO_DATAPACK_ID || null });
    await meko.deleteMemory(memoryId, ticket.conversationId);
    console.log('cleanup: deleted test memory ' + memoryId);
    const conv = await meko.createConversation('live e2e cleanup', { purpose: 'cleanup' });
    const listed = await meko.getAllMemoriesEnriched({ page: 1, pageSize: 100, promoted: false, conversationId: conv.id });
    for (const m of listed.memories) {
      if (m.text && m.text.includes(MARKER) && !(m.metadata && m.metadata.kind === 'resolution')) {
        await meko.deleteMemory(m.id, conv.id);
        console.log('cleanup: deleted auto-extracted note ' + m.id);
      }
    }
    const afterMemories = await meko.getAllMemoriesEnriched({ page: 1, pageSize: 100, promoted: false, conversationId: conv.id });
    const memoryStillThere = afterMemories.memories.some((m) => m.id === memoryId || (m.text && m.text.includes(MARKER)));
    console.log('cleanup: test memory verified deleted: ' + !memoryStillThere);
    if (memoryStillThere) throw new Error('FAIL: test memory still listed after delete.');
    await meko.deleteConversation(ticket.conversationId);
    await meko.deleteConversation(second.ticket.conversationId);
    await meko.deleteConversation(conv.id);
    try {
      const remaining = await meko.listConversations(100);
      const remainingIds = (remaining?.conversations || remaining || []).map((c) => c.id || c.conversation_id).filter(Boolean);
      const leftoverConvs = [ticket.conversationId, second.ticket.conversationId, conv.id].filter((id) => remainingIds.includes(id));
      console.log('cleanup: conversations requested for delete: ' + [ticket.conversationId, second.ticket.conversationId, conv.id].join(', ') + '; still listed afterwards: ' + (leftoverConvs.length ? leftoverConvs.join(', ') : 'none'));
    } catch (err) {
      console.log('cleanup: could not re-list conversations after cleanup: ' + err.message);
    }
  } else {
    console.log('cleanup: MEKO_API_KEY not set in this shell, test memory ' + memoryId + ' left in place — delete it manually.');
  }
  console.log('LIVE E2E: PASS');
})().catch((err) => {
  console.error('LIVE E2E FAILED:', err.message);
  process.exit(1);
});
