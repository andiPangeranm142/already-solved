'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildLearningSignals,
  learningAdjustment,
  applyLearningToMatches,
  knowledgeMatchScore,
  summarizeLearning,
} = require('../server/lib/learning');

test('proven reuse is counted once per resolved ticket', () => {
  const signals = buildLearningSignals({
    tickets: [{
      id: 't1',
      status: 'resolved',
      appliedMemoryId: 'm1',
      resolution: { memoryId: 'm2' },
      trace: [],
    }],
    sessions: [{ ticketId: 't1', fromMemory: true, appliedMemoryId: 'm1' }],
  });
  assert.equal(signals.get('m1').provenReuse, 1);
});

test('session fallback counts proven reuse when the ticket is gone', () => {
  const signals = buildLearningSignals({
    tickets: [],
    sessions: [{ ticketId: 'old', fromMemory: true, appliedMemoryId: 'm1' }],
  });
  assert.equal(signals.get('m1').provenReuse, 1);
});

test('conflict decisions raise the kept fix and lower the set-aside fix within caps', () => {
  const signals = buildLearningSignals({
    tickets: [{
      id: 't1',
      status: 'open',
      conflictDecisions: [{
        type: 'resolved',
        keptMemoryId: 'kept',
        setAsideMemoryIds: ['aside'],
      }],
      trace: [],
    }],
  });
  assert.equal(signals.get('kept').conflictKept, 1);
  assert.equal(learningAdjustment(signals.get('aside')), -0.04);
  assert.equal(learningAdjustment({ provenReuse: 99, conflictSetAside: 99 }), 0.01);
});

test('learning can reorder close matches but keeps relevance visible', () => {
  const signals = buildLearningSignals({
    tickets: [
      { id: 't1', status: 'resolved', appliedMemoryId: 'proven', trace: [] },
      { id: 't2', status: 'resolved', appliedMemoryId: 'proven', trace: [] },
    ],
  });
  const ranked = applyLearningToMatches([
    { memoryId: 'fresh', score: 0.70 },
    { memoryId: 'proven', score: 0.66 },
  ], signals);
  assert.equal(ranked[0].memoryId, 'proven');
  assert.equal(ranked[0].score, 0.66);
  assert.equal(ranked[0].rankScore, 0.72);
  assert.equal(ranked[0].learning.provenReuse, 2);
});

test('knowledge read-back score matches the ticket issue text', () => {
  const score = knowledgeMatchScore(
    'Checkout button does nothing on Safari. Payment iframe session is missing.',
    {
      text: 'RESOLVED: Checkout button does nothing on Safari',
      trace: {
        title: 'Checkout button does nothing on Safari',
        symptoms: 'Checkout button unresponsive on Safari. Payment iframe session is missing.',
      },
    },
  );
  assert.ok(score >= 0.5, `expected a strong knowledge score, got ${score}`);
});

test('learning summary counts only proven events', () => {
  const signals = buildLearningSignals({
    tickets: [
      { id: 't1', status: 'resolved', appliedMemoryId: 'm1', trace: [] },
      {
        id: 't2',
        status: 'open',
        conflictDecisions: [{ type: 'dismissed', memberMemoryIds: ['m1', 'm2'] }],
        trace: [],
      },
    ],
  });
  assert.deepEqual(summarizeLearning(signals), {
    provenReuseEvents: 1,
    memoriesWithProvenReuse: 1,
    conflictDecisions: 1,
    memoriesAdjusted: 1,
    provenReuseStep: 0.03,
    provenReuseCap: 0.09,
    conflictSetAsideStep: -0.04,
    conflictSetAsideCap: -0.08,
  });
});
