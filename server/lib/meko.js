// Meko MCP adapter — already-solved
// Speaks MCP directly over HTTPS JSON-RPC (streamable HTTP), no SDK.
// Verified against the live Meko MCP server v3.2.4 on 29 Nov 2026:
//   - initialize returns HTTP 200; the server is stateless (no session header).
//   - Tool results arrive as SSE frames: data: {"jsonrpc":"2.0",...,"result":
//     {"content":[{"type":"text","text":"{...json...}"}]}}.
//   - memory_delete_by_id takes `memory_id` (NOT `id`).
//   - conversation_delete takes `conversation_id` (NOT `id`).
//   - track_token_usage REQUIRES a `name` argument and rejects `agent_id`.
//   - memory_search returns a fused `score` plus `raw_similarity_score`,
//     metadata, created_at and run_id per result.
//   - Validation failures can arrive as HTTP 200 with a JSON body carrying
//     an `error` key, so the adapter inspects the text, not just the status.
// The API key is held here server-side only and is never logged or returned.
'use strict';

const DEFAULT_ENDPOINT = 'https://mcp.mekodata.ai/mcp';
const DEFAULT_AGENT_ID = 'already-solved:web';

class MekoError extends Error {
  constructor(code, message, recovery, status) {
    super(message);
    this.name = 'MekoError';
    this.code = code; // MEKO_UNREACHABLE | MEKO_VALIDATION | MEKO_ERROR | MEKO_NOT_CONFIGURED
    this.recovery = recovery || 'Check your connection and your Meko key, then try again.';
    if (status) this.status = status;
  }
}

function parseSse(text) {
  const out = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('data:')) {
      const payload = trimmed.slice(5).trim();
      if (payload && payload !== '[DONE]') {
        try { out.push(JSON.parse(payload)); } catch { /* ignore malformed frame */ }
      }
    }
  }
  if (out.length === 0 && text.trim().startsWith('{')) {
    try { out.push(JSON.parse(text)); } catch { /* not JSON */ }
  }
  return out;
}

// Extract the tool-result text from a parsed MCP message.
function extractText(message) {
  const content = message && message.result && message.result.content;
  if (Array.isArray(content)) {
    return content.map((block) => block.text || '').join('\n');
  }
  if (typeof message?.result === 'string') return message.result;
  return '';
}

// Parse tool text as JSON when possible; otherwise return the raw text.
function parseToolText(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try { return JSON.parse(trimmed); } catch { return trimmed; }
  }
  return trimmed;
}

// Detect a server-side error hidden inside an HTTP-200 text payload.
// Returns an error string, or null when the payload looks fine.
function detectTextError(parsed, rawText) {
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const err = parsed.error;
    if (typeof err === 'string' && err) return err;
    if (err && typeof err === 'object') {
      return err.message || err.detail || JSON.stringify(err).slice(0, 300);
    }
    if (parsed.status === 'error' && parsed.message) return String(parsed.message);
  }
  if (typeof rawText === 'string' && /validation error/i.test(rawText)) {
    return rawText.slice(0, 300);
  }
  return null;
}

function parseMetadata(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    try { return JSON.parse(raw); } catch { return { _raw: raw }; }
  }
  return {};
}

// Meko auto-extracts a short summary memory from every conversation turn
// (conversation_add_message). Those notes carry metadata with no `kind`
// and hold no fix, so they are not resolutions: keep them out of the
// match list and the memory list. A memory counts as a resolution when it
// was stored by this desk (kind === 'resolution') or carries no metadata
// at all (unknown origin, kept rather than hidden).
function isResolutionMemory(memory) {
  if (!memory) return false;
  const metadata = memory.metadata || {};
  if (Object.keys(metadata).length === 0) return true;
  return metadata.kind === 'resolution';
}
function normalizeMemory(raw) {
  if (!raw || typeof raw !== 'object') return null;
  // Text field varies by call: memory_search and memory_get_by_id use
  // `memory`, memory_get_all rows use `data`.
  const text = raw.text || raw.memory || raw.data || raw.content || '';
  return {
    id: raw.id || raw.memory_id || null,
    text: String(text),
    score: typeof raw.score === 'number' ? raw.score : null,
    rawSimilarityScore: typeof raw.raw_similarity_score === 'number' ? raw.raw_similarity_score : null,
    metadata: parseMetadata(raw.metadata),
    createdAt: raw.created_at || raw.createdAt || null,
    runId: raw.run_id || null,
    conversationId: raw.conversation_id || null,
    promoted: Boolean(raw.promoted),
  };
}

function scoreOf(raw) {
  for (const key of ['score', 'relevance', 'similarity', 'raw_similarity_score']) {
    if (typeof raw[key] === 'number' && Number.isFinite(raw[key])) return raw[key];
  }
  return null;
}

function normalizeKnowledgeHit(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = raw.chunk_text || raw.text || raw.content || raw.memory || raw.data || '';
  if (!text) return null;
  return {
    id: raw.document_id || raw.id || raw.chunk_id || null,
    documentId: raw.document_id || null,
    title: raw.title || raw.filename || raw.file_name || raw.source || 'Product knowledge',
    text: String(text),
    score: scoreOf(raw),
    metadata: parseMetadata(raw.metadata),
    createdAt: raw.created_at || raw.createdAt || null,
  };
}

function normalizeConversationHit(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = raw.text || raw.summary || raw.content || [raw.input, raw.output].filter(Boolean).join('\n') || '';
  if (!text) return null;
  return {
    id: raw.conversation_id || raw.id || raw.message_id || null,
    title: raw.title || 'Past conversation',
    text: String(text),
    score: scoreOf(raw),
    metadata: parseMetadata(raw.metadata),
    createdAt: raw.created_at || raw.createdAt || null,
  };
}

function bucketRows(parsed, names) {
  if (!parsed || typeof parsed !== 'object') return [];
  const roots = [parsed, parsed.results, parsed.buckets, parsed.sources].filter((x) => x && typeof x === 'object');
  for (const root of roots) {
    for (const name of names) {
      const value = root[name];
      if (Array.isArray(value)) return value;
      if (value && Array.isArray(value.results)) return value.results;
      if (value && Array.isArray(value.items)) return value.items;
    }
  }
  return [];
}

function createMekoClient(options) {
  const apiKey = options.apiKey || '';
  const endpoint = options.endpoint || DEFAULT_ENDPOINT;
  const datapackId = options.datapackId || null;
  const agentId = options.agentId || DEFAULT_AGENT_ID;
  // Bound every Meko call below the hosted function cap, and abort the
  // underlying request on timeout instead of leaving it running.
  const timeoutMs = Number(options.timeoutMs || process.env.MEKO_REQUEST_TIMEOUT_MS || 7000);

  let requestId = 1;
  let sessionId = null;
  let initialized = false;

  function requireKey() {
    if (!apiKey) {
      throw new MekoError(
        'MEKO_NOT_CONFIGURED',
        'No Meko API key is configured.',
        'Set the MEKO_API_KEY environment variable, then restart the server.',
      );
    }
  }

  async function post(body, extraHeaders) {
    requireKey();
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: 'Bearer ' + apiKey,
      ...extraHeaders,
    };
    if (sessionId) headers['Mcp-Session-Id'] = sessionId;
    let res;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal });
    } catch (err) {
      clearTimeout(timer);
      const timedOut = err && err.name === 'AbortError';
      throw new MekoError(
        'MEKO_UNREACHABLE',
        timedOut
          ? 'Memory did not answer within ' + Math.round(timeoutMs / 1000) + ' seconds.'
          : 'Memory is unreachable right now: ' + err.message,
        'Check your connection and your Meko key, then try the search again. The ticket is safe; nothing was lost.',
      );
    }
    const text = await res.text().finally(() => clearTimeout(timer));
    const newSession = res.headers.get('mcp-session-id');
    if (newSession) sessionId = newSession;
    return { status: res.status, text, messages: parseSse(text) };
  }

  async function initialize() {
    if (initialized) return;
    const { status, text, messages } = await post({
      jsonrpc: '2.0', id: requestId++, method: 'initialize',
      params: {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'already-solved', version: '0.1.0' },
      },
    });
    const msg = messages[messages.length - 1];
    if (status !== 200 || !msg || !msg.result) {
      const detail = (msg && msg.error) ? JSON.stringify(msg.error) : text.slice(0, 300);
      throw new MekoError(
        'MEKO_ERROR',
        'Meko did not accept the session handshake (HTTP ' + status + '). ' + detail,
        'Check your Meko key and that https://mcp.mekodata.ai is reachable, then restart the server.',
        status,
      );
    }
    initialized = true;
  }

  async function callTool(name, args) {
    await initialize();
    const payload = {
      jsonrpc: '2.0', id: requestId++, method: 'tools/call',
      params: { name, arguments: args },
    };
    let attempt = await post(payload);
    let msg = attempt.messages[attempt.messages.length - 1];
    // A stale session can surface as a 404 or a JSON-RPC session error;
    // re-handshake once and retry before giving up.
    if ((attempt.status === 404 || (msg && msg.error && /session/i.test(String(msg.error.message || '')))) && sessionId) {
      sessionId = null;
      initialized = false;
      await initialize();
      attempt = await post(payload);
      msg = attempt.messages[attempt.messages.length - 1];
    }
    if (attempt.status !== 200) {
      throw new MekoError(
        'MEKO_ERROR',
        'Meko returned HTTP ' + attempt.status + ' for ' + name + '. ' + attempt.text.slice(0, 300),
        'Check your connection and your Meko key, then try again.',
        attempt.status,
      );
    }
    if (!msg) {
      throw new MekoError(
        'MEKO_ERROR',
        'Meko returned an empty response for ' + name + '.',
        'Try again. If the problem repeats, check that https://mcp.mekodata.ai is reachable.',
      );
    }
    if (msg.error) {
      throw new MekoError(
        'MEKO_ERROR',
        'Meko reported an error for ' + name + ': ' + JSON.stringify(msg.error).slice(0, 300),
        'Try again with different input. If the problem repeats, check the Meko key.',
      );
    }
    if (msg.result && msg.result.isError) {
      const text = extractText(msg);
      throw new MekoError(
        'MEKO_VALIDATION',
        'Meko rejected the ' + name + ' call: ' + text.slice(0, 300),
        'Check the input and try again.',
      );
    }
    const text = extractText(msg);
    const parsed = parseToolText(text);
    const hiddenError = detectTextError(parsed, text);
    if (hiddenError) {
      const isValidation = /valid|required|missing|invalid/i.test(hiddenError);
      throw new MekoError(
        isValidation ? 'MEKO_VALIDATION' : 'MEKO_ERROR',
        'Meko returned an error for ' + name + ': ' + hiddenError,
        isValidation
          ? 'Check the input and try again.'
          : 'Check your connection and your Meko key, then try again.',
      );
    }
    return { parsed, text };
  }

  function withDatapack(args) {
    return datapackId ? { ...args, datapack_id: datapackId } : args;
  }

  function pickId(parsed, keys) {
    if (!parsed || typeof parsed !== 'object') return null;
    for (const key of keys) {
      if (typeof parsed[key] === 'string' && parsed[key]) return parsed[key];
    }
    if (parsed.conversation && typeof parsed.conversation.id === 'string') return parsed.conversation.id;
    if (parsed.memory && typeof parsed.memory.id === 'string') return parsed.memory.id;
    // memory_add returns {results: [{id, memory, event: "ADD", ...}]}.
    if (Array.isArray(parsed.results) && parsed.results[0]) {
      const first = parsed.results[0];
      if (typeof first.id === 'string' && first.id) return first.id;
    }
    return null;
  }

  return {
    // Low-level call, exposed for tests and for tools with no wrapper yet.
    callTool,
    parseSse,
    extractText,

    async createConversation(title, metadata) {
      const { parsed } = await callTool('conversation_create', withDatapack({
        agent_id: agentId,
        title: title || 'already-solved ticket',
        metadata: metadata ? JSON.stringify(metadata) : undefined,
      }));
      const id = pickId(parsed, ['id', 'conversation_id']);
      if (!id) throw new MekoError('MEKO_ERROR', 'Meko created a conversation but returned no id.', 'Try creating the ticket again.');
      return { id, raw: parsed };
    },

    async addMessage(conversationId, { input, output, reasoning, metadata }) {
      const { parsed } = await callTool('conversation_add_message', withDatapack({
        conversation_id: conversationId,
        agent_id: agentId,
        input,
        output,
        reasoning: reasoning || undefined,
        metadata: metadata ? JSON.stringify(metadata) : undefined,
      }));
      return parsed;
    },

    async addMemory({ text, conversationId, metadata }) {
      const { parsed } = await callTool('memory_add', withDatapack({
        text,
        conversation_id: conversationId,
        agent_id: agentId,
        metadata: metadata ? JSON.stringify(metadata) : undefined,
      }));
      const id = pickId(parsed, ['id', 'memory_id']);
      return { id, raw: parsed };
    },

    async searchMemory({ query, conversationId, limit }) {
      const { parsed } = await callTool('memory_search', withDatapack({
        query,
        conversation_id: conversationId,
        agent_id: agentId,
        limit: limit || 5,
      }));
      const rows = Array.isArray(parsed?.results) ? parsed.results
        : Array.isArray(parsed?.memories) ? parsed.memories
        : Array.isArray(parsed) ? parsed : [];
      return { results: rows.map(normalizeMemory).filter(Boolean), raw: parsed };
    },

    async getMemory(memoryId, conversationId) {
      const { parsed } = await callTool('memory_get_by_id', withDatapack({
        memory_id: memoryId,
        conversation_id: conversationId,
        agent_id: agentId,
      }));
      // NOTE: the response object itself is the memory; its text lives in
      // the `memory` field (a string), so pass the whole object through.
      return normalizeMemory(parsed);
    },

    async getAllMemories({ page, pageSize, promoted, conversationId }) {
      const { parsed } = await callTool('memory_get_all', withDatapack({
        conversation_id: conversationId,
        agent_id: agentId,
        page: page || 1,
        page_size: pageSize || 50,
        promoted: Boolean(promoted),
      }));
      // Regular lists use `memories`; promoted lists use `promoted_memories`.
      const rows = Array.isArray(parsed?.memories) ? parsed.memories
        : Array.isArray(parsed?.promoted_memories) ? parsed.promoted_memories : [];
      return {
        memories: rows.map(normalizeMemory).filter(Boolean),
        total: typeof parsed?.total === 'number' ? parsed.total : rows.length,
        page: parsed?.page || page || 1,
        totalPages: parsed?.total_pages || 1,
      };
    },

    // Enriched list: memory_get_all rows carry no metadata, so each row
    // is read back with memory_get_by_id to get its metadata and full
    // text. Rows that fail to read back fall through with what get_all
    // gave us (text in `data`, no metadata).
    async getAllMemoriesEnriched({ page, pageSize, promoted, conversationId }) {
      const list = await this.getAllMemories({ page, pageSize, promoted, conversationId });
      const enriched = await Promise.all(list.memories.map(async (row) => {
        try {
          const full = await this.getMemory(row.id, conversationId);
          return full && full.id ? full : row;
        } catch {
          // Flag the fallback: callers that decide from metadata (the
          // seed check) must not treat a failed read as "not present".
          return { ...row, metadataMissing: true };
        }
      }));
      return { ...list, memories: enriched };
    },

    async updateMemory(memoryId, text, conversationId) {
      const { parsed } = await callTool('memory_update', withDatapack({
        memory_id: memoryId,
        text,
        conversation_id: conversationId,
        agent_id: agentId,
      }));
      return parsed;
    },

    async promoteMemory(memoryIds, conversationId) {
      const { parsed } = await callTool('memory_promote', withDatapack({
        conversation_id: conversationId,
        memory_ids: memoryIds,
        agent_id: agentId,
      }));
      return parsed;
    },

    async deleteMemory(memoryId, conversationId) {
      const { parsed } = await callTool('memory_delete_by_id', withDatapack({
        memory_id: memoryId,
        conversation_id: conversationId,
        agent_id: agentId,
      }));
      return parsed;
    },

    async getConversation(conversationId, includeMessages) {
      const { parsed } = await callTool('conversation_get', withDatapack({
        conversation_id: conversationId,
        agent_id: agentId,
        include_messages: Boolean(includeMessages),
      }));
      return parsed;
    },

    async listConversations(limit) {
      const { parsed } = await callTool('conversation_list', withDatapack({
        agent_id: agentId,
        limit: limit || 20,
      }));
      return parsed;
    },

    async deleteConversation(conversationId) {
      const { parsed } = await callTool('conversation_delete', withDatapack({
        conversation_id: conversationId,
        agent_id: agentId,
      }));
      return parsed;
    },

    async describeDatapack(includeStatus, conversationId) {
      // datapack_describe rejects an empty conversation_id, so callers
      // must pass a real one (the server passes its housekeeping id).
      const { parsed } = await callTool('datapack_describe', {
        datapack_id: datapackId || '',
        include_status: Boolean(includeStatus),
        conversation_id: conversationId || '',
      });
      return parsed;
    },

    // Artifacts are whole files in the datapack, content-addressed by
    // SHA-256. Verified live 22 Dec 2026: artifact_put requires
    // filename, content_base64, content_type, conversation_id and
    // returns artifact_id, content_hash, size_bytes, stored_in.
    // artifact_get requires content_hash and conversation_id and
    // returns the same fields plus content_base64 for files under
    // 1 MB. Decision packets are a few KB, so they stay inline.
    async putArtifact({ filename, content, contentType, conversationId }) {
      const bytes = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
      const { parsed } = await callTool('artifact_put', withDatapack({
        filename,
        content_base64: bytes.toString('base64'),
        content_type: contentType || 'application/octet-stream',
        conversation_id: conversationId,
        agent_id: agentId,
      }));
      const hash = parsed && (parsed.content_hash || parsed.hash || parsed.artifact_hash);
      if (!hash) throw new MekoError('MEKO_ERROR', 'Meko stored the artifact but returned no content hash.', 'Try resolving again; uploading the same packet returns the same hash.');
      return {
        artifactId: parsed.artifact_id || null,
        contentHash: hash,
        filename: parsed.filename || filename,
        contentType: parsed.content_type || contentType || null,
        sizeBytes: typeof parsed.size_bytes === 'number' ? parsed.size_bytes : bytes.length,
        storedIn: parsed.stored_in || null,
      };
    },

    async getArtifact(contentHash, conversationId) {
      const { parsed } = await callTool('artifact_get', withDatapack({
        content_hash: contentHash,
        conversation_id: conversationId,
        agent_id: agentId,
      }));
      if (!parsed || typeof parsed !== 'object') {
        throw new MekoError('MEKO_ERROR', 'Meko returned no artifact content.', 'Check the packet hash and try again.');
      }
      const encoded = parsed.content_base64 || parsed.content_base64_large || '';
      const content = encoded ? Buffer.from(encoded, 'base64').toString('utf8') : (parsed.text || parsed.content || '');
      return {
        artifactId: parsed.artifact_id || null,
        contentHash: parsed.content_hash || contentHash,
        filename: parsed.filename || null,
        contentType: parsed.content_type || null,
        sizeBytes: typeof parsed.size_bytes === 'number' ? parsed.size_bytes : Buffer.byteLength(content),
        storedIn: parsed.stored_in || null,
        content,
      };
    },

    // One retrieval across memory, knowledge base, and past
    // conversations. Buckets stay labelled by source so product
    // documents are never mistaken for verified fixes.
    async contextSearch({ query, conversationId, limit }) {
      const { parsed } = await callTool('context_search', withDatapack({
        query,
        conversation_id: conversationId,
        agent_id: agentId,
        limit: limit || 8,
        force_source: 'auto',
      }));
      return {
        memory: bucketRows(parsed, ['memory', 'memories']).map(normalizeMemory).filter(Boolean),
        knowledge: bucketRows(parsed, ['knowledge_base', 'knowledgebase', 'knowledge']).map(normalizeKnowledgeHit).filter(Boolean),
        conversations: bucketRows(parsed, ['conversation', 'conversations']).map(normalizeConversationHit).filter(Boolean),
        matchQuality: parsed && (parsed.match_quality || parsed.matchQuality) || null,
        agentHint: parsed && (parsed.agent_hint || parsed.agentHint) || null,
        raw: parsed,
      };
    },

    async searchKnowledge({ query, conversationId, limit }) {
      const { parsed } = await callTool('knowledgebase_search', withDatapack({
        query,
        conversation_id: conversationId,
        agent_id: agentId,
        limit: limit || 8,
      }));
      const rows = Array.isArray(parsed?.results) ? parsed.results
        : Array.isArray(parsed?.knowledge_base) ? parsed.knowledge_base
        : Array.isArray(parsed) ? parsed : bucketRows(parsed, ['knowledge_base', 'knowledgebase', 'knowledge']);
      return { results: rows.map(normalizeKnowledgeHit).filter(Boolean), raw: parsed };
    },

    // Knowledge ingestion is content-addressed: identical bytes return
    // already_uploaded and create no copy. The presigned URL accepts
    // exactly the declared size and SHA-256 for five minutes.
    async uploadKnowledgeDocument({ filename, content, conversationId }) {
      const bytes = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
      const crypto = require('crypto');
      const contentHash = crypto.createHash('sha256').update(bytes).digest('hex');
      const { parsed } = await callTool('knowledgebase_upload_document', withDatapack({
        filename,
        size: bytes.length,
        content_hash: contentHash,
        content_head_base64: bytes.subarray(0, 3072).toString('base64'),
        conversation_id: conversationId,
        datapack_id: datapackId || undefined,
      }));
      if (parsed && (parsed.already_uploaded || parsed.alreadyUploaded)) {
        return { filename, contentHash, sizeBytes: bytes.length, alreadyUploaded: true, documentKey: parsed.key || parsed.document_key || null, state: 'completed' };
      }
      const uploadUrl = parsed && (parsed.upload_url || parsed.url || parsed.presigned_url || parsed.put_url);
      if (!uploadUrl) throw new MekoError('MEKO_ERROR', 'Meko returned no knowledge upload URL.', 'Check the document type and size, then try ingestion again.');
      // Meko returns a presigned S3 POST: every returned field must be
      // sent as multipart form data, with the file part last. Sending
      // the raw bytes instead is rejected with HTTP 412.
      let body = bytes;
      let headers = parsed.headers || {};
      if (parsed.fields && typeof parsed.fields === 'object') {
        const form = new FormData();
        for (const [field, value] of Object.entries(parsed.fields)) form.append(field, String(value));
        form.append('file', new Blob([bytes]), filename);
        body = form;
        headers = {};
      }
      const res = await fetch(uploadUrl, { method: parsed.method || 'POST', body, headers });
      if (!res.ok) throw new MekoError('MEKO_ERROR', 'Knowledge upload failed with HTTP ' + res.status + '.', 'Request a fresh upload URL and try ingestion again.', res.status);
      return {
        filename,
        contentHash,
        sizeBytes: bytes.length,
        alreadyUploaded: false,
        documentKey: parsed.key || parsed.document_key || parsed.document_id || null,
        state: 'indexing',
      };
    },

    async knowledgeDocumentStatus({ documentKey, conversationId }) {
      const { parsed } = await callTool('knowledgebase_document_status', withDatapack({
        document_key: documentKey,
        conversation_id: conversationId,
        datapack_id: datapackId || undefined,
      }));
      return {
        state: parsed && (parsed.state || parsed.status) || null,
        message: parsed && parsed.message || null,
        raw: parsed,
      };
    },

    async trackTokenUsage({ conversationId, name, inputTokens, outputTokens, model }) {
      // track_token_usage REQUIRES `name` and rejects `agent_id`.
      const { parsed } = await callTool('track_token_usage', withDatapack({
        conversation_id: conversationId,
        name,
        input_tokens: inputTokens || 0,
        output_tokens: outputTokens || 0,
        model: model || undefined,
      }));
      return parsed;
    },
  };
}

module.exports = { createMekoClient, MekoError, parseSse, extractText, normalizeMemory, normalizeKnowledgeHit, normalizeConversationHit, isResolutionMemory, DEFAULT_ENDPOINT, DEFAULT_AGENT_ID };
