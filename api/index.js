// already-solved — Vercel serverless adapter
// Vercel runs serverless functions, not a long-lived Node process. This thin
// adapter reuses the existing request handler from server/index.js with no
// product-logic change.
// Routing: vercel.json rewrites /api/:path* to /api/index?path=/api/:path*.
// A rewrite changes the URL the function sees, so the original path is
// restored from the `path` query parameter before dispatch. When the
// function is invoked without a rewrite (original URL intact), the handler
// runs unchanged.
'use strict';

const { handleRequest } = require('../server/index.js');

module.exports = (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const originalPath = url.searchParams.get('path');
    if (originalPath && originalPath.startsWith('/api/')) {
      url.searchParams.delete('path');
      const qs = url.searchParams.toString();
      req.url = originalPath + (qs ? '?' + qs : '');
    }
  } catch {
    // Keep req.url as-is; the handler returns 404 for unknown paths.
  }
  return handleRequest(req, res);
};
