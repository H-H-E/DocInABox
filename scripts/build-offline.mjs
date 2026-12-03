import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(path.join(directory, entry.name)) : [path.join(directory, entry.name)]);
}
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
// Browsers transparently decode Content-Encoding. A downloadable .gz/.br file
// would be hashed as decoded bytes, unlike its on-disk digest. Cache the raw
// equivalent instead; exclude our own generated outputs for idempotent reruns.
const all = files('dist').filter(file => !/\.(map|gz|br)$/.test(file) && !file.endsWith('_headers') && !['sw.js', 'offline-manifest.json'].includes(path.basename(file)));
// Multi-gigabyte operator-provisioned weights are streamed into OPFS on explicit
// install, never read into build memory or placed in the lightweight SW cache.
const staticFiles = all.filter(file => !path.relative('dist', file).split(path.sep).join('/').startsWith('models/') || path.basename(file) === 'manifest.json');
const entries = staticFiles.map(file => ({ path: './' + path.relative('dist', file).split(path.sep).join('/'), bytes: fs.statSync(file).size, sha256: digest(fs.readFileSync(file)) }));
const core = entries.filter(e => !e.path.startsWith('./runtime/'));
const runtime = entries.filter(e => e.path.startsWith('./runtime/'));
const version = digest(Buffer.from(JSON.stringify(core))).slice(0, 16);
const runtimeVersion = digest(Buffer.from(JSON.stringify(runtime))).slice(0, 16);
const code = `/* Generated from actual build bytes. No patient/session data is ever cached here. */
const CORE = ${JSON.stringify(core)};
const RUNTIME = ${JSON.stringify(runtime)};
const CORE_CACHE = 'docinabox-core-${version}';
const RUNTIME_CACHE = 'docinabox-runtime-${runtimeVersion}';
const root = self.registration.scope;
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
async function checkedFetch(entry) {
  const response = await fetch(new URL(entry.path, root), {cache: 'reload', credentials: 'same-origin'});
  if (!response.ok) throw new Error('Asset unavailable');
  const bytes = await response.clone().arrayBuffer();
  if (bytes.byteLength !== entry.bytes || hex(await crypto.subtle.digest('SHA-256', bytes)) !== entry.sha256) throw new Error('Asset integrity mismatch');
  return response;
}
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CORE_CACHE);
  await Promise.all(CORE.map(async entry => cache.put(new URL(entry.path, root), await checkedFetch(entry))));
  await cache.put(new URL('./offline-ready', root), new Response('verified'));
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(name => (name.startsWith('docinabox-core-') || name.startsWith('docinabox-runtime-')) && ![CORE_CACHE, RUNTIME_CACHE].includes(name)).map(name => caches.delete(name)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !request.url.startsWith(root)) return;
  event.respondWith((async () => {
    const coreCache = await caches.open(CORE_CACHE);
    // Vite/CDN static responses may vary on Origin. Precache requests and
    // module/style requests have different Origin headers. Verified build
    // bytes are invariant, so ignore Vary for these static caches only.
    const cached = await coreCache.match(request, {ignoreSearch: true, ignoreVary: true});
    if (cached) return cached;
    if (request.mode === 'navigate') return (await coreCache.match(new URL('./index.html', root))) || fetch(request);
    const runtimeEntry = RUNTIME.find(entry => new URL(entry.path, root).href === url.origin + url.pathname);
    if (runtimeEntry) {
      const runtimeCache = await caches.open(RUNTIME_CACHE);
      const hit = await runtimeCache.match(request, {ignoreSearch: true, ignoreVary: true});
      if (hit) return hit;
      try { const response = await checkedFetch(runtimeEntry); await runtimeCache.put(request, response.clone()); return response; }
      catch { return new Response('Optional local model runtime unavailable. Reference mode remains available.', {status:503}); }
    }
    try { return await fetch(request); } catch { return new Response('Offline resource unavailable', {status:503}); }
  })());
});
`;
fs.writeFileSync('dist/sw.js', code);
const bundledModelPath = 'dist/models/medgemma-2-e4b-it.litertlm';
const modelBytes = fs.existsSync(bundledModelPath) ? fs.statSync(bundledModelPath).size : null;
const manifest = { version, coreBytes: core.reduce((n, e) => n + e.bytes, 0), optionalRuntimeBytes: runtime.reduce((n, e) => n + e.bytes, 0), modelBytes, core, runtime };
fs.writeFileSync('dist/offline-manifest.json', JSON.stringify(manifest, null, 2));
fs.writeFileSync('evaluation/results/build-size.json', JSON.stringify({ version, coreBytes: manifest.coreBytes, optionalRuntimeBytes: manifest.optionalRuntimeBytes, modelBundled: modelBytes !== null, modelBytes, note: 'Raw transfer bytes before HTTP compression; excludes source maps. Model weights use separate OPFS storage on explicit install. Runtime downloads only on model initialization.' }, null, 2) + '\n');
console.log(`Verified offline shell: ${manifest.coreBytes} bytes; optional runtime: ${manifest.optionalRuntimeBytes} bytes; model: ${modelBytes === null ? 'provider download / local import' : modelBytes + ' provisioned bytes, excluded from app cache'}.`);
