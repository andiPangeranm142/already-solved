// Metrics math — already-solved
// Pure functions: no I/O, no Meko. The dashboard numbers must match a
// hand check of the same session log, so these cases pin the rules:
// baseline 7 minutes, per-ticket savings clamped at zero, reuse rate is
// memory-resolved / total resolved.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  BASELINE_HANDLE_MINUTES,
  minutesSavedForTicket,
  handleMinutesBetween,
  computeMetrics,
} = require('../server/lib/metrics');

test('baseline handle time is 7 minutes', () => {
  assert.equal(BASELINE_HANDLE_MINUTES, 7);
});

test('minutes saved: faster than baseline saves the difference', () => {
  assert.equal(minutesSavedForTicket(2), 5);
  assert.equal(minutesSavedForTicket(0), 7);
  assert.equal(minutesSavedForTicket(6.5), 0.5);
});

test('minutes saved: slower than baseline saves zero, never negative', () => {
  assert.equal(minutesSavedForTicket(7), 0);
  assert.equal(minutesSavedForTicket(12), 0);
  assert.equal(minutesSavedForTicket(45), 0);
});

test('minutes saved: missing handle time falls back to baseline (zero saved)', () => {
  assert.equal(minutesSavedForTicket(undefined), 0);
  assert.equal(minutesSavedForTicket(null), 0);
  assert.equal(minutesSavedForTicket(NaN), 0);
});

test('handle time between two timestamps, in minutes', () => {
  assert.equal(handleMinutesBetween('2026-11-29T09:00:00.000Z', '2026-11-29T09:03:30.000Z'), 3.5);
  assert.equal(handleMinutesBetween('2026-11-29T09:00:00.000Z', '2026-11-29T09:00:00.000Z'), 0);
});

test('handle time returns null for bad input', () => {
  assert.equal(handleMinutesBetween(null, '2026-11-29T09:00:00.000Z'), null);
  assert.equal(handleMinutesBetween('not-a-date', '2026-11-29T09:00:00.000Z'), null);
  assert.equal(handleMinutesBetween('2026-11-29T09:05:00.000Z', '2026-11-29T09:00:00.000Z'), null);
});

test('computeMetrics: empty log is all zeros, no division error', () => {
  const m = computeMetrics([]);
  assert.equal(m.totalResolved, 0);
  assert.equal(m.memoryResolved, 0);
  assert.equal(m.reuseRate, 0);
  assert.equal(m.reuseRatePercent, 0);
  assert.equal(m.minutesSaved, 0);
  assert.equal(m.avgHandleMinutes, null);
});

test('computeMetrics: reuse rate is memory-resolved / total resolved', () => {
  const log = [
    { resolvedAt: '2026-11-29T09:05:00Z', handleMinutes: 3, fromMemory: true },
    { resolvedAt: '2026-11-29T09:10:00Z', handleMinutes: 9, fromMemory: false },
    { resolvedAt: '2026-11-29T09:15:00Z', handleMinutes: 5, fromMemory: true },
    { resolvedAt: '2026-11-29T09:20:00Z', handleMinutes: 4, fromMemory: false },
  ];
  const m = computeMetrics(log);
  assert.equal(m.totalResolved, 4);
  assert.equal(m.memoryResolved, 2);
  assert.equal(m.freshResolved, 2);
  assert.equal(m.reuseRate, 0.5);
  assert.equal(m.reuseRatePercent, 50);
});

test('computeMetrics: minutes saved counts only memory-resolved tickets, clamped per ticket', () => {
  const log = [
    { resolvedAt: '2026-11-29T09:05:00Z', handleMinutes: 2, fromMemory: true }, // saves 5
    { resolvedAt: '2026-11-29T09:10:00Z', handleMinutes: 11, fromMemory: true }, // saves 0, not -4
    { resolvedAt: '2026-11-29T09:15:00Z', handleMinutes: 1, fromMemory: false }, // fresh: saves nothing
  ];
  const m = computeMetrics(log);
  assert.equal(m.minutesSaved, 5);
});

test('computeMetrics: average handle time covers every resolved ticket', () => {
  const log = [
    { resolvedAt: '2026-11-29T09:05:00Z', handleMinutes: 2, fromMemory: true },
    { resolvedAt: '2026-11-29T09:10:00Z', handleMinutes: 4, fromMemory: false },
  ];
  assert.equal(computeMetrics(log).avgHandleMinutes, 3);
});

test('computeMetrics: hand-check example from the session log', () => {
  // Three tickets: two from memory (3 min and 6 min), one fresh (8 min).
  // Reuse rate 2/3, saved (7-3) + (7-6) = 5 minutes.
  const log = [
    { resolvedAt: '2026-11-29T09:03:00Z', handleMinutes: 3, fromMemory: true },
    { resolvedAt: '2026-11-29T09:09:00Z', handleMinutes: 6, fromMemory: true },
    { resolvedAt: '2026-11-29T09:17:00Z', handleMinutes: 8, fromMemory: false },
  ];
  const m = computeMetrics(log);
  assert.equal(m.reuseRatePercent, 67);
  assert.equal(m.minutesSaved, 5);
  assert.equal(m.avgHandleMinutes, 5.7);
});
