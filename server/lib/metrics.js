// Metrics, already-solved
// Pure functions only: no I/O, no Meko, no dates from the clock.
// Every number on the dashboard is computed from the session log by these
// functions, never hardcoded.
//
// Rules (from the MVP):
//   - Baseline handle time is 7 minutes per ticket.
//   - Handle time is measured from ticket intake (createdAt, also stored
//     as workStartedAt) to resolve.
//   - Minutes saved per ticket is clamped at zero: max(0, 7 - handleMinutes).
//     A ticket that took longer than baseline saved nothing, it did not
//     "lose" minutes.
//   - Reuse rate = tickets resolved from memory / total tickets resolved.
//     With no resolved tickets the rate is 0, not a division error.
'use strict';

const BASELINE_HANDLE_MINUTES = 7;

// Minutes saved by resolving one ticket from memory.
// handleMinutes may be fractional; the result is rounded to one decimal.
function minutesSavedForTicket(handleMinutes, baselineMinutes) {
  const baseline = typeof baselineMinutes === 'number' ? baselineMinutes : BASELINE_HANDLE_MINUTES;
  const handle = typeof handleMinutes === 'number' && Number.isFinite(handleMinutes) ? handleMinutes : baseline;
  return Math.max(0, Math.round((baseline - handle) * 10) / 10);
}

// Handle time in minutes between two ISO timestamps.
// Returns null when either timestamp is missing or invalid, or when the
// end is before the start.
function handleMinutesBetween(startedAt, resolvedAt) {
  const start = Date.parse(startedAt);
  const end = Date.parse(resolvedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return Math.round(((end - start) / 60000) * 10) / 10;
}

// Compute the dashboard numbers from session-log entries.
// Each entry: { resolvedAt, handleMinutes, fromMemory, memoryId? }.
// Entries missing a usable handle time fall back to the baseline (0 saved).
function computeMetrics(entries, baselineMinutes) {
  const baseline = typeof baselineMinutes === 'number' ? baselineMinutes : BASELINE_HANDLE_MINUTES;
  const log = Array.isArray(entries) ? entries : [];
  const totalResolved = log.length;
  const memoryResolved = log.filter((e) => e && e.fromMemory === true).length;
  const minutesSaved = log.reduce((sum, e) => {
    if (!e || e.fromMemory !== true) return sum;
    return sum + minutesSavedForTicket(e.handleMinutes, baseline);
  }, 0);
  const handleTimes = log
    .map((e) => (e && typeof e.handleMinutes === 'number' ? e.handleMinutes : null))
    .filter((v) => v !== null);
  const avgHandleMinutes = handleTimes.length
    ? Math.round((handleTimes.reduce((a, b) => a + b, 0) / handleTimes.length) * 10) / 10
    : null;
  return {
    totalResolved,
    memoryResolved,
    freshResolved: totalResolved - memoryResolved,
    reuseRate: totalResolved === 0 ? 0 : Math.round((memoryResolved / totalResolved) * 1000) / 1000,
    reuseRatePercent: totalResolved === 0 ? 0 : Math.round((memoryResolved / totalResolved) * 100),
    minutesSaved: Math.round(minutesSaved * 10) / 10,
    baselineMinutes: baseline,
    avgHandleMinutes,
  };
}

module.exports = { BASELINE_HANDLE_MINUTES, minutesSavedForTicket, handleMinutesBetween, computeMetrics };
