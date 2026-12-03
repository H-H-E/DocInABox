import fs from 'node:fs';
import path from 'node:path';

const origin = 'node_modules/@litert-lm/core/wasm';
const destination = 'public/runtime';
if (!fs.existsSync(origin)) throw new Error('Install pinned @litert-lm/core before preparing the runtime');
fs.mkdirSync(destination, { recursive: true });
let bytes = 0;
for (const name of fs.readdirSync(origin)) {
  if (!/\.(js|wasm)$/.test(name)) continue;
  const source = path.join(origin, name);
  fs.copyFileSync(source, path.join(destination, name));
  bytes += fs.statSync(source).size;
}
console.log(`Self-hosted LiteRT-LM runtime prepared (${bytes} bytes). Optional files are excluded from initial reference caching.`);
