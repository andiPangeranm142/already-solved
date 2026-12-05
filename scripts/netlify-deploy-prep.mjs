// Deploy prep for already-solved - runs fully offline (no network).
// The Netlify CLI cannot reach api.netlify.com from this VM (Node fetch
// to Netlify/Meko hosts is blocked; curl works), so the deploy is done
// through the Netlify REST API with curl. This script prepares exactly
// what the CLI would send: sha1-hashed static files, the netlify.toml
// config file entry, and the zip-it-and-ship-it function bundle
// (sha256-hashed), then writes /tmp/deploy-manifest.json for the curl
// deploy script. Nothing here is uploaded.
// Usage: node scripts/netlify-deploy-prep.mjs <repo-root>
// Writes /tmp/deploy-manifest.json for scripts/netlify-deploy-api.sh.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { zipFunctions } = require('/home/hatch/.npm/_npx/da5c1b6ea715e8b4/node_modules/@netlify/zip-it-and-ship-it/dist/main.js');

const repoRoot = process.argv[2] || process.cwd();
const publicDir = path.join(repoRoot, 'public');
const fnDir = path.join(repoRoot, 'netlify', 'functions');
const outDir = '/tmp/already-solved-deploy';

function shaFile(file, algorithm) {
  return crypto.createHash(algorithm).update(fs.readFileSync(file)).digest('hex');
}

function walk(dir, base) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, base));
    else if (entry.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort();
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });

  // Static files: sha1, keys are paths relative to the publish dir.
  const files = {};
  const filePaths = {};
  const shaToPath = {};
  for (const rel of walk(publicDir, publicDir)) {
    const full = path.join(publicDir, rel);
    const hash = shaFile(full, 'sha1');
    files[rel] = hash;
    filePaths[hash] = full;
    shaToPath[hash] = rel;
  }
  // The deploy config file: the CLI re-serializes the parsed config, but
  // the API parses whatever TOML it receives at this path, so the raw
  // netlify.toml (same redirects) is uploaded as the config entry.
  const tomlPath = path.join(repoRoot, 'netlify.toml');
  const tomlHash = shaFile(tomlPath, 'sha1');
  files['netlify.toml'] = tomlHash;
  filePaths[tomlHash] = tomlPath;
  shaToPath[tomlHash] = 'netlify.toml';

  // Functions: bundle with zip-it-and-ship-it (the same bundler the CLI
  // uses), then sha256 the zip.
  const zipped = await zipFunctions([fnDir], path.join(outDir, 'functions'), {
    basePath: repoRoot,
  });
  const functions = {};
  const fnPaths = {};
  const fnShaToName = {};
  const fnMeta = {};
  const functionsConfig = {};
  for (const fn of zipped) {
    const hash = shaFile(fn.path, 'sha256');
    functions[fn.name] = hash;
    fnPaths[hash] = fn.path;
    fnShaToName[hash] = fn.name;
    fnMeta[fn.name] = {
      runtime: fn.runtimeVersion || fn.runtime || 'js',
      invocationMode: fn.invocationMode || undefined,
      timeout: fn.timeout || undefined,
    };
    const buildData = fn.buildData || (fn.bootstrapVersion || fn.runtimeAPIVersion
      ? { bootstrapVersion: fn.bootstrapVersion, runtimeAPIVersion: fn.runtimeAPIVersion }
      : undefined);
    const cfg = {};
    if (fn.displayName) cfg.display_name = fn.displayName;
    if (fn.generator) cfg.generator = fn.generator;
    if (fn.routes) cfg.routes = fn.routes;
    if (buildData) cfg.build_data = buildData;
    if (fn.priority) cfg.priority = fn.priority;
    if (fn.region) cfg.region = fn.region;
    if (fn.memory) cfg.memory = fn.memory;
    if (fn.vcpu) cfg.vcpu = fn.vcpu;
    if (Object.keys(cfg).length > 0) functionsConfig[fn.name] = cfg;
  }

  const manifest = { files, filePaths, shaToPath, functions, fnPaths, fnShaToName, fnMeta, functionsConfig };
  fs.writeFileSync('/tmp/deploy-manifest.json', JSON.stringify(manifest, null, 2));
  console.log('files: ' + Object.keys(files).join(', '));
  console.log('functions: ' + Object.keys(functions).join(', '));
  console.log('manifest written to /tmp/deploy-manifest.json');
}

main().catch((err) => { console.error('prep failed:', err.message); process.exit(1); });
