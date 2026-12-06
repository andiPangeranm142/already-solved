// already-solved — Netlify Functions adapter
// Netlify runs serverless functions, not a long-lived Node process. This thin
// adapter reuses the existing request handler from server/index.js with no
// product-logic change. It bridges a Netlify Function event (httpMethod,
// headers, body) to the Node-style req/res the handler expects, and maps the
// captured response back to Netlify's { statusCode, headers, body } shape.
//
// Routing: netlify.toml rewrites /api/* to /.netlify/functions/api/:splat.
// The rewrite changes the path the function sees, so the original path is
// restored from event.rawUrl (the untouched request URL) when available.
// Direct invocation (/.netlify/functions/api/...) is handled the same way by
// stripping the function prefix.
//
// NOTE: Free-plan synchronous functions cap at 10s (cannot be raised on
// Free). Measured Meko calls peak at ~7.3s (/api/memories), so this is tight
// but within the limit.
'use strict';

const { Readable } = require('stream');
const { setEnvironmentContext } = require('@netlify/blobs');
const { handleRequest } = require('../../server/index.js');

const FUNCTION_PREFIX = '/.netlify/functions/api';

function reconstructUrl(event) {
  // Prefer the untouched request URL: it keeps the original /api/... path
  // and query string exactly as the browser sent them.
  const raw = typeof event.rawUrl === 'string' && event.rawUrl ? event.rawUrl : null;
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.pathname === '/api' || parsed.pathname.startsWith('/api/')) {
        return parsed.pathname + parsed.search;
      }
      if (parsed.pathname === FUNCTION_PREFIX || parsed.pathname.startsWith(FUNCTION_PREFIX + '/')) {
        const stripped = parsed.pathname.slice(FUNCTION_PREFIX.length) || '/api';
        return (stripped.startsWith('/api') ? stripped : '/api' + stripped) + parsed.search;
      }
      return parsed.pathname + parsed.search;
    } catch {
      // Fall through to event.path below.
    }
  }
  // Fallback: event.path plus the parsed query string.
  let pathname = event.path || '/';
  if (pathname === FUNCTION_PREFIX || pathname.startsWith(FUNCTION_PREFIX + '/')) {
    const stripped = pathname.slice(FUNCTION_PREFIX.length) || '/api';
    pathname = stripped.startsWith('/api') ? stripped : '/api' + stripped;
  }
  const qs = event.queryStringParameters
    ? new URLSearchParams(event.queryStringParameters).toString()
    : '';
  return pathname + (qs ? '?' + qs : '');
}

function buildRequest(event, url) {
  const bodyBuffer = event.isBase64Encoded
    ? Buffer.from(event.body || '', 'base64')
    : Buffer.from(event.body || '', 'utf8');
  // A Readable stream gives the handler the req.on('data'/'end'/'error')
  // interface its readBody() expects.
  const req = Readable.from(bodyBuffer.length ? [bodyBuffer] : []);
  req.method = event.httpMethod || 'GET';
  req.url = url;
  req.headers = event.headers || {};
  return req;
}

function buildResponse() {
  let statusCode = 200;
  let headers = {};
  const chunks = [];
  let ended = false;
  let resolveEnded;
  const endedPromise = new Promise((resolve) => { resolveEnded = resolve; });
  const res = {
    writeHead(status, hdrs) {
      statusCode = status;
      if (hdrs) headers = { ...headers, ...hdrs };
    },
    setHeader(name, value) {
      headers[name] = value;
    },
    end(data) {
      if (data !== undefined && data !== null) {
        chunks.push(Buffer.isBuffer(data) ? data : Buffer.from(String(data)));
      }
      ended = true;
      resolveEnded();
    },
  };
  return {
    res,
    result() {
      return {
        statusCode,
        headers,
        body: Buffer.concat(chunks).toString('utf8'),
      };
    },
    waitEnded() {
      return endedPromise;
    },
    get ended() {
      return ended;
    },
  };
}

// Connect the Blobs context for this invocation, BEFORE the first
// ticket-store use (the server creates the store lazily inside
// handleRequest). Netlify injects the context on the event: a base64
// JSON blob in event.blobs ({ url, token }) plus x-nf-site-id /
// x-nf-deploy-id headers.
//
// Deliberately NOT connectLambda(event): that helper also sets
// edgeURL from the payload, and with consistency 'strong' the SDK
// then requires an uncachedEdgeURL next to it — which the Lambda
// payload does not carry. Every strong read then throws
// BlobsConsistencyError ("has not been configured with a
// 'uncachedEdgeURL' property"), which is what broke GET /api/tickets
// on the first Blobs deploy (6 Dec 2026). Setting the context with
// siteID + token only (no edgeURL) makes the client talk to the
// Blobs API — the origin — instead of the edge, where reads are
// always fresh and no uncached URL is needed. Direct/local
// invocations carry no `blobs` field: skip, and the server falls back
// to the file store (or fails loudly when TICKET_STORE=blobs).
function connectBlobsContext(event) {
  if (typeof event.blobs !== 'string' || !event.blobs) return false;
  let data;
  try {
    data = JSON.parse(Buffer.from(event.blobs, 'base64').toString('utf8'));
  } catch (err) {
    console.error('Could not decode the Blobs context on the event:', err);
    return false;
  }
  const headers = event.headers || {};
  const siteID = headers['x-nf-site-id'];
  const deployID = headers['x-nf-deploy-id'];
  if (!data || typeof data.token !== 'string' || !data.token || !siteID) {
    console.error('Blobs context on the event is incomplete (need a token and x-nf-site-id); Blobs store unavailable for this invocation.');
    return false;
  }
  const context = { siteID, token: data.token };
  if (deployID) context.deployID = deployID;
  setEnvironmentContext(context);
  return true;
}

exports.handler = async (event) => {
  connectBlobsContext(event);
  const url = reconstructUrl(event);
  const req = buildRequest(event, url);
  const response = buildResponse();
  try {
    await handleRequest(req, response.res);
  } catch (err) {
    // handleRequest catches its own errors, but guard anyway so the
    // function never hangs past the platform timeout.
    if (!response.ended) {
      response.res.writeHead(500, { 'Content-Type': 'application/json' });
      response.res.end(JSON.stringify({
        error: { code: 'INTERNAL', message: 'Something went wrong on the server.', recovery: 'Try again.' },
      }));
    }
    console.error('Unhandled error in Netlify adapter:', err);
  }
  if (!response.ended) {
    // Defensive: the handler always ends the response; if it somehow did
    // not, answer 500 instead of letting the invocation hang.
    await Promise.race([response.waitEnded(), new Promise((r) => setTimeout(r, 100))]);
  }
  if (!response.ended) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: { code: 'INTERNAL', message: 'No response produced.', recovery: 'Try again.' } }),
    };
  }
  return response.result();
};
