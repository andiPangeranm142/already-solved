// Conflict detection — already-solved
// Two stored resolutions can disagree: Raka stores fix A for an issue,
// Maya stores fix B for the same issue. The desk used to silently take
// the highest relevance score. Now it surfaces the disagreement and
// asks an agent to pick the fix that stands.
//
// The rule is a text fingerprint, not semantic understanding, and the
// thresholds below were picked from measured token overlap (see
// docs/conflicts.md): the same issue reworded scores ~0.74 Dice, two
// different demo issues score 0.00-0.07, two different fixes score
// ~0.23 Jaccard, the same fix reworded scores ~0.76. The thresholds sit
// in the gap, with the dismiss path as the escape hatch when the
// heuristic is wrong either way.
'use strict';

const crypto = require('crypto');

// Words that carry no problem identity. Kept short on purpose: the
// fingerprint is meant to catch "same issue", and these words appear in
// almost every ticket.
const STOPWORDS = new Set(
  ('a an and are as at be but by can could did do does for from had has have ' +
   'he her his how i if in is it its of on or our she that the their then ' +
   'there these they this to was we were what when where which who will ' +
   'with would you your').split(' '),
);

// Problem similarity: two memories are about the same issue when the
// Dice coefficient of their issue-token sets is at least this high.
const PROBLEM_DICE_MIN = 0.5;
// Fix difference: two fixes count as different when the Jaccard
// coefficient of their fix-token sets is below this.
const FIX_JACCARD_MAX = 0.5;
// A fix shorter than this many content tokens cannot be compared
// honestly, so it falls back to plain text inequality.
const MIN_FIX_TOKENS = 3;
// Relevance gate: a conflict group only surfaces when it is about THIS
// ticket, not merely about an issue two stored fixes disagree on. Meko
// returns the top 5 matches for any query, and unrelated memories
// routinely score 0.29-0.37 (the seed band); two disagreeing memories
// for one issue therefore used to appear on every ticket once they were
// in the top 5. A group is shown only when its best member is a strong
// match for the current ticket, clearing BOTH bars:
//   - absolute: best member score >= GROUP_MIN_BEST_SCORE (0.5), and
//   - relative: best member score >= GROUP_MIN_TOP_FRACTION (0.6) of
//     the search's top score.
// Measured live 6 Dec 2026 (see docs/conflicts.md): on an SSO ticket
// the disagreeing SSO memories scored 0.84 / 0.43 (best 0.84, top
// 0.84) -> shown; on a Safari-checkout ticket the same memories scored
// 0.33 / 0.32 against a 0.75 top seed -> hidden. The gate uses the
// group's BEST member score, not its worst: the two SSO fixes score
// very differently against their own issue (0.84 vs 0.43), and the
// weaker member is relevant by sharing the issue fingerprint, not by
// its own score. A group that fails the gate is hidden, not dismissed:
// it can surface again on another ticket where it is relevant.
const GROUP_MIN_BEST_SCORE = 0.5;
const GROUP_MIN_TOP_FRACTION = 0.6;

// Light suffix stripping so "loops" and "looping" count as the same
// word. The same stemming runs on both sides, so a quirk (e.g. "glass"
// -> "glas") is consistent and cannot create a false difference.
function stem(word) {
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2);
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1);
  return word;
}

function tokenize(text) {
  const out = new Set();
  for (const raw of String(text || '').toLowerCase().split(/[^a-z0-9]+/)) {
    if (raw.length < 3 || STOPWORDS.has(raw)) continue;
    out.add(stem(raw));
  }
  return out;
}

// The issue fingerprint: the sorted, unique, normalized content tokens
// of the ticket title plus its symptoms (the description at resolve
// time). Stored in the memory metadata at resolve so search can group
// memories without re-reading their text.
function issueTokens(title, symptoms) {
  return [...new Set([...tokenize(title), ...tokenize(symptoms)])].sort();
}

function issueFingerprint(tokens) {
  return crypto.createHash('sha256').update(tokens.join('|')).digest('hex');
}

function dice(setA, setB) {
  const a = setA instanceof Set ? setA : new Set(setA);
  const b = setB instanceof Set ? setB : new Set(setB);
  let inter = 0;
  for (const token of a) if (b.has(token)) inter++;
  if (a.size + b.size === 0) return 0;
  return (2 * inter) / (a.size + b.size);
}

function jaccard(setA, setB) {
  const a = setA instanceof Set ? setA : new Set(setA);
  const b = setB instanceof Set ? setB : new Set(setB);
  let inter = 0;
  for (const token of a) if (b.has(token)) inter++;
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : inter / union;
}

function sameProblem(tokensA, tokensB) {
  return dice(tokensA, tokensB) >= PROBLEM_DICE_MIN;
}

function differentFix(fixA, fixB) {
  const a = tokenize(fixA);
  const b = tokenize(fixB);
  if (a.size < MIN_FIX_TOKENS || b.size < MIN_FIX_TOKENS) {
    // Too short to compare by tokens: any wording difference counts.
    return String(fixA || '').trim().toLowerCase() !== String(fixB || '').trim().toLowerCase();
  }
  return jaccard(a, b) < FIX_JACCARD_MAX;
}

// Read the issue fingerprint back out of a Meko memory's metadata.
// Memories stored before conflict detection (including all seeds) carry
// no issueTokens and return null: no fingerprint, never a conflict.
function issueTokensFromMetadata(metadata) {
  if (!metadata || typeof metadata !== 'object') return null;
  if (!Array.isArray(metadata.issueTokens) || metadata.issueTokens.length === 0) return null;
  return metadata.issueTokens.filter((t) => typeof t === 'string' && t);
}

// The effective relevance threshold for a search whose best match
// scores topScore: the group must clear both the absolute floor and
// the relative bar.
function relevanceThreshold(topScore) {
  return Math.max(GROUP_MIN_BEST_SCORE, GROUP_MIN_TOP_FRACTION * (topScore || 0));
}

function bestScoreOf(members) {
  return members.reduce((best, m) => Math.max(best, typeof m.score === 'number' ? m.score : 0), 0);
}

// A group is relevant to the current ticket when its best-matching
// member clears the threshold. Null scores count as 0 (no signal, so
// the group hides rather than showing on unknown relevance).
function groupRelevant(members, topScore) {
  return bestScoreOf(members) >= relevanceThreshold(topScore);
}

// Group the matches of one search into conflict groups. A group is two
// or more matches that are about the same issue (Dice >= 0.5 on issue
// tokens) but prescribe different fixes (fix Jaccard < 0.5). Groups are
// connected components over pairwise conflicts, so three disagreeing
// fixes for one issue form one group, not three. The group id is a
// stable hash of the sorted member memory ids.
//
// Only groups relevant to the current ticket are returned: a group's
// best member score must clear the relevance gate (absolute 0.5 and
// 0.6x the search's top score, see GROUP_MIN_BEST_SCORE). A group
// that fails the gate is omitted, not dismissed; it can surface on
// another ticket where it is relevant.
function findConflicts(matches) {
  const candidates = (matches || []).map((m) => ({
    memoryId: m.memoryId,
    title: m.title,
    fix: (m.trace && m.trace.fix) || '',
    score: m.score,
    storedByAgent: m.storedByAgent || null,
    createdAt: m.createdAt || null,
    issueTokens: issueTokensFromMetadata(m.metadata),
  })).filter((m) => m.issueTokens && m.issueTokens.length > 0);

  // Union-find over pairwise conflicts.
  const parent = candidates.map((_, i) => i);
  function find(i) {
    while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
    return i;
  }
  function union(i, j) {
    const ri = find(i);
    const rj = find(j);
    if (ri !== rj) parent[ri] = rj;
  }
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      if (sameProblem(candidates[i].issueTokens, candidates[j].issueTokens)
        && differentFix(candidates[i].fix, candidates[j].fix)) {
        union(i, j);
      }
    }
  }
  const groups = new Map();
  for (let i = 0; i < candidates.length; i++) {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(candidates[i]);
  }
  const out = [];
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const memberIds = members.map((m) => m.memoryId).sort();
    const id = 'cf-' + crypto.createHash('sha256').update(memberIds.join(',')).digest('hex').slice(0, 12);
    out.push({
      id,
      memberIds,
      bestScore: bestScoreOf(members),
      members: members.map((m) => ({
        memoryId: m.memoryId,
        title: m.title,
        fix: m.fix,
        score: m.score,
        storedByAgent: m.storedByAgent,
        createdAt: m.createdAt,
      })),
    });
  }
  // Relevance gate: the top score is the best score of the whole
  // search, including seeds and other non-members, so a group that
  // trails an unrelated top match stays hidden on this ticket.
  const topScore = bestScoreOf(matches || []);
  return out.filter((g) => groupRelevant(g.members, topScore));
}

module.exports = {
  STOPWORDS,
  PROBLEM_DICE_MIN,
  FIX_JACCARD_MAX,
  MIN_FIX_TOKENS,
  GROUP_MIN_BEST_SCORE,
  GROUP_MIN_TOP_FRACTION,
  relevanceThreshold,
  groupRelevant,
  stem,
  tokenize,
  issueTokens,
  issueFingerprint,
  dice,
  jaccard,
  sameProblem,
  differentFix,
  issueTokensFromMetadata,
  findConflicts,
};
