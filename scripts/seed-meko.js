// Seed the 12 demo resolutions into Meko — already-solved
// Usage: MEKO_API_KEY=<key> npm run seed
// Idempotent: checks memory_get_all for an existing memory whose metadata
// carries the same seedTicket, and only stores the missing ones.
// Prints counts and memory ids only. Never prints the API key.
'use strict';

const { createMekoClient } = require('../server/lib/meko');
const { SEED_TICKETS, buildMemoryText } = require('../server/lib/seed-data');

async function main() {
  const apiKey = process.env.MEKO_API_KEY || '';
  if (!apiKey) {
    console.error('MEKO_API_KEY is not set. Set it and run again.');
    process.exit(1);
  }
  const meko = createMekoClient({ apiKey, datapackId: process.env.MEKO_DATAPACK_ID || null });
  const conv = await meko.createConversation('seed demo data', { purpose: 'seed-demo' });
  const [regular, promoted] = await Promise.all([
    meko.getAllMemoriesEnriched({ page: 1, pageSize: 100, promoted: false, conversationId: conv.id }),
    meko.getAllMemoriesEnriched({ page: 1, pageSize: 100, promoted: true, conversationId: conv.id }),
  ]);
  // A seed counts as present whether it sits in regular memory or was
  // already promoted to shared knowledge; never store it twice.
  const seeded = new Set(
    [...regular.memories, ...promoted.memories]
      .map((m) => m.metadata && m.metadata.seedTicket)
      .filter(Boolean),
  );
  const created = [];
  const skipped = [];
  for (const seed of SEED_TICKETS) {
    if (seeded.has(seed.seedTicket)) { skipped.push(seed.seedTicket); continue; }
    const seedConv = await meko.createConversation('Seed: ' + seed.title, { seedTicket: seed.seedTicket });
    const { id } = await meko.addMemory({
      text: buildMemoryText(seed),
      conversationId: seedConv.id,
      metadata: {
        kind: 'resolution',
        demo: true,
        seedTicket: seed.seedTicket,
        customer: seed.customer,
        channel: seed.channel,
        fromMemory: false,
      },
    });
    created.push({ seedTicket: seed.seedTicket, memoryId: id });
    console.log('stored ' + seed.seedTicket + ' -> memory ' + id);
  }
  console.log('Seed complete: ' + created.length + ' created, ' + skipped.length + ' already present, ' + SEED_TICKETS.length + ' total.');
}

main().catch((err) => {
  console.error('Seed failed:', err.message);
  if (err.recovery) console.error('Recovery:', err.recovery);
  process.exit(1);
});
