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
const { connectLambda } = require('@netlify/blobs');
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

exports.handler = async (event) => {
  // Connect the Blobs context BEFORE the first ticket-store use.
  // Netlify injects the context on the event (a base64 JSON blob in
  // event.blobs, plus x-nf-site-id / x-nf-deploy-id headers);
  // connectLambda decodes it into NETLIFY_BLOBS_CONTEXT so getStore()
  // works. Without this call the server's lazy store creation finds no
  // context and silently falls back to the per-instance file store —
  // the 6 Dec 2026 wiring bug (production reported ticketStore "file"
  // even though the Blobs code was deployed). Direct/local invocations
  // carry no `blobs` field: skip, and the server falls back to the
  // file store (or fails loudly when TICKET_STORE=blobs).
  if (typeof event.blobs === 'string' && event.blobs) {
    try {
      connectLambda(event);
    } catch (err) {
      console.error('connectLambda failed; Blobs store unavailable for this invocation:', err);
    }
  }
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
