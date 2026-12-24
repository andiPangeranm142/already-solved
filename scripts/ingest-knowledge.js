'use strict';

// Ingest the product knowledge documents into the Meko knowledge base.
// Identical bytes are idempotent in Meko: the upload call returns
// already_uploaded and creates no copy, so rerunning this script is
// safe. Use --dry-run to list files, sizes, and hashes with no key
// and no network call.
//
//   node scripts/ingest-knowledge.js --dry-run
//   MEKO_API_KEY=<key> node scripts/ingest-knowledge.js

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createMekoClient } = require('../server/lib/meko');

const DOCS_DIR = path.join(__dirname, '..', 'docs', 'product-knowledge');

function listDocuments() {
  return fs.readdirSync(DOCS_DIR)
    .filter((name) => /\.(md|txt)$/i.test(name))
    .sort()
    .map((filename) => {
      const content = fs.readFileSync(path.join(DOCS_DIR, filename));
      return {
        filename,
        content,
        sizeBytes: content.length,
        contentHash: crypto.createHash('sha256').update(content).digest('hex'),
      };
    });
}

async function main() {
  const documents = listDocuments();
  if (process.argv.includes('--dry-run')) {
    for (const doc of documents) {
      console.log(doc.filename + ' ' + doc.sizeBytes + ' bytes sha256:' + doc.contentHash);
    }
    console.log(documents.length + ' product knowledge documents ready. No network call made.');
    return;
  }
  if (!process.env.MEKO_API_KEY) {
    console.error('Set MEKO_API_KEY first, or run with --dry-run.');
    process.exit(1);
  }
  const meko = createMekoClient({
    apiKey: process.env.MEKO_API_KEY,
    endpoint: process.env.MEKO_ENDPOINT || undefined,
    datapackId: process.env.MEKO_DATAPACK_ID || null,
  });
  const conversation = await meko.createConversation('Product knowledge ingestion', { purpose: 'knowledge-ingestion' });
  for (const doc of documents) {
    const uploaded = await meko.uploadKnowledgeDocument({
      filename: doc.filename,
      content: doc.content,
      conversationId: conversation.id,
    });
    if (uploaded.alreadyUploaded) {
      console.log(doc.filename + ': already in the knowledge base, no copy created.');
      continue;
    }
    let state = uploaded.state;
    for (let attempt = 0; attempt < 30 && uploaded.documentKey && state !== 'completed' && state !== 'failed'; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const status = await meko.knowledgeDocumentStatus({ documentKey: uploaded.documentKey, conversationId: conversation.id });
      state = status.state;
      if (state === 'failed') throw new Error(doc.filename + ' indexing failed: ' + (status.message || 'unknown error'));
    }
    console.log(doc.filename + ': uploaded, indexing state ' + (state || 'unknown') + '.');
  }
}

if (require.main === module) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}

module.exports = { listDocuments };
