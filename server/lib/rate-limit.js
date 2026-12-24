// already-solved — per-IP rate limiting (best-effort, in-memory)
// A token bucket per client IP, one-minute fixed windows. The point is
// to stop a single client from hammering the Meko-backed endpoints,
// not to meter honest use: 30 POSTs/min/IP overall, 10/min/IP for the
// expensive calls (GET /api/memories?refresh=1, POST /api/seed-demo,
// and PATCH /api/memories/:id).
// Plain GETs (health, tickets, cached memories) stay unthrottled.
// On a serverless host each invocation may be a fresh process, so the
// bucket is best-effort there, not a hard guarantee.
'use strict';

const WINDOW_MS = 60 * 1000;
const POST_LIMIT_PER_MINUTE = 30;
const EXPENSIVE_LIMIT_PER_MINUTE = 10;

// key -> { count, windowStart }
const buckets = new Map();

function getHeader(req, name) {
  const headers = req.headers || {};
  if (headers[name] !== undefined) return headers[name];
  const lower = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) return headers[key];
  }
  return undefined;
}

function clientIp(req) {
  // Netlify sets x-nf-client-connection-ip itself; a client-supplied
  // x-forwarded-for must not let one visitor rotate rate-limit buckets.
  const nfIp = getHeader(req, 'x-nf-client-connection-ip');
  if (typeof nfIp === 'string' && nfIp.trim()) return nfIp.trim();
  const forwarded = getHeader(req, 'x-forwarded-for');
  if (typeof forwarded === 'string' && forwarded.trim()) return forwarded.split(',')[0].trim();
  if (req.socket && req.socket.remoteAddress) return req.socket.remoteAddress;
  return 'unknown';
}

function hitBucket(key, limit) {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || now - bucket.windowStart >= WINDOW_MS) {
    bucket = { count: 0, windowStart: now };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  const retryAfter = Math.max(1, Math.ceil((WINDOW_MS - (now - bucket.windowStart)) / 1000));
  return { allowed: bucket.count <= limit, retryAfter };
}

// Returns null when the request is allowed, or { retryAfter } in
// seconds when it must be answered 429.
function checkRateLimit(req) {
  const url = new URL(req.url, 'http://localhost');
  const ip = clientIp(req);
  if (req.method === 'GET' && url.pathname === '/api/memories' && url.searchParams.get('refresh') === '1') {
    const result = hitBucket('refresh:' + ip, EXPENSIVE_LIMIT_PER_MINUTE);
    return result.allowed ? null : { retryAfter: result.retryAfter };
  }
  if (req.method === 'GET' && url.pathname.startsWith('/api/artifacts/')) {
    const result = hitBucket('artifact:' + ip, EXPENSIVE_LIMIT_PER_MINUTE);
    return result.allowed ? null : { retryAfter: result.retryAfter };
  }
  if (req.method === 'PATCH' && url.pathname.startsWith('/api/memories/')) {
    const result = hitBucket('patch:' + ip, EXPENSIVE_LIMIT_PER_MINUTE);
    return result.allowed ? null : { retryAfter: result.retryAfter };
  }
  if (req.method === 'POST') {
    if (url.pathname.endsWith('/agent-resolve')) {
      const result = hitBucket('agent:' + ip, EXPENSIVE_LIMIT_PER_MINUTE);
      return result.allowed ? null : { retryAfter: result.retryAfter };
    }
    if (url.pathname === '/api/seed-demo') {
      const result = hitBucket('seed:' + ip, EXPENSIVE_LIMIT_PER_MINUTE);
      return result.allowed ? null : { retryAfter: result.retryAfter };
    }
    const result = hitBucket('post:' + ip, POST_LIMIT_PER_MINUTE);
    return result.allowed ? null : { retryAfter: result.retryAfter };
  }
  return null;
}

// Tests only: clear every bucket so one test cannot spend the next
// test's budget.
function resetRateLimits() {
  buckets.clear();
}

module.exports = { checkRateLimit, resetRateLimits, getHeader, clientIp };
