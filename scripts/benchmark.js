'use strict';

// Run the reproducible local benchmark and write the raw result.
//   node scripts/benchmark.js
//   node scripts/benchmark.js --write docs/benchmark-results.json

const fs = require('fs');
const path = require('path');
const { runBenchmark } = require('../server/lib/benchmark');

async function main() {
  const result = await runBenchmark();
  const writeIndex = process.argv.indexOf('--write');
  if (writeIndex >= 0 && process.argv[writeIndex + 1]) {
    const target = path.resolve(process.argv[writeIndex + 1]);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify(result, null, 2) + '\n');
    const summary = { benchmark: result.benchmark, corpus: result.corpus, cases: result.cases, repeatCases: result.repeatCases, novelCases: result.novelCases, injectionCases: result.injectionCases, memoryFirst: result.memoryFirst, baselineNoMemory: result.baselineNoMemory };
    fs.writeFileSync(path.join(__dirname, '..', 'server', 'lib', 'benchmark-summary.json'), JSON.stringify(summary, null, 2) + '\n');
    console.log('Wrote ' + target);
  }
  console.log(JSON.stringify({
    cases: result.cases,
    repeatCases: result.repeatCases,
    novelCases: result.novelCases,
    injectionCases: result.injectionCases,
    memoryFirst: result.memoryFirst,
    baselineNoMemory: result.baselineNoMemory,
  }, null, 2));
}

if (require.main === module) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
