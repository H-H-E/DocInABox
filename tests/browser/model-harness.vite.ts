import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { ModelSpec } from '../../src/models/catalog';

// These are synthetic fixture bytes, not a language model or an inference stub.
export const FIXTURE_BYTES = Buffer.from(Array.from({ length: 1024 * 1024 + 333 }, (_, index) => (index * 31 + Math.floor(index / 251)) & 255));
export const FIXTURE_TOKEN = 'hf_browserFixtureReadToken123456789';
export const FIXTURE_SPEC: ModelSpec = {
  id: 'installer-fixture', repository: 'fixture/model-installer', revision: 'a'.repeat(40),
  filename: 'fixture.litertlm', bytes: FIXTURE_BYTES.length, sha256: createHash('sha256').update(FIXTURE_BYTES).digest('hex'),
  downloadUrl: `https://huggingface.co/fixture/model-installer/resolve/${'a'.repeat(40)}/fixture.litertlm`,
  pageUrl: 'https://huggingface.co/fixture/model-installer', termsUrl: 'https://huggingface.co/fixture/model-installer',
};

const headers = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' https://huggingface.co; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  worker: { format: 'iife' },
  build: {
    target: 'es2022', outDir: fileURLToPath(new URL('../../test-results/model-harness', import.meta.url)), emptyOutDir: true,
    rollupOptions: { input: fileURLToPath(new URL('./model-harness.html', import.meta.url)) },
  },
  preview: { host: '127.0.0.1', port: 4174, strictPort: true, headers },
  plugins: [{
    name: 'synthetic-model-stream',
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://127.0.0.1:4174');
        const match = url.pathname.match(/^\/fixtures\/(ok|slow|ignore|bad-range|corrupt)\/models\/fixture\.litertlm$/);
        if (!match) return next();
        const mode = match[1];
        response.setHeader('Access-Control-Allow-Origin', '*');
        response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        response.setHeader('Access-Control-Allow-Headers', 'authorization, range');
        response.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length');
        response.setHeader('Cache-Control', 'no-store');
        if (request.method === 'OPTIONS') { response.statusCode = 204; response.end(); return; }
        const requestedOffset = Number(request.headers.range?.match(/^bytes=(\d+)-$/)?.[1] ?? 0);
        const offset = mode === 'ignore' ? 0 : requestedOffset;
        if (offset < 0 || offset >= FIXTURE_BYTES.length) { response.statusCode = 416; response.end(); return; }
        const bytes = mode === 'corrupt' ? Buffer.from(FIXTURE_BYTES) : FIXTURE_BYTES;
        if (mode === 'corrupt') bytes[Math.floor(bytes.length / 2)] ^= 0xff;
        response.statusCode = offset ? 206 : 200;
        response.setHeader('Content-Type', 'application/octet-stream');
        response.setHeader('Content-Length', bytes.length - offset);
        if (offset) response.setHeader('Content-Range', `bytes ${mode === 'bad-range' ? offset - 1 : offset}-${bytes.length - 1}/${bytes.length}`);
        let position = offset;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const pump = () => {
          if (response.destroyed) return;
          if (position === bytes.length) { response.end(); return; }
          const end = Math.min(position + 64 * 1024, bytes.length);
          const ready = response.write(bytes.subarray(position, end));
          position = end;
          if (mode === 'slow') timer = setTimeout(pump, 35);
          else if (ready) setImmediate(pump);
          else response.once('drain', pump);
        };
        response.once('close', () => { if (timer) clearTimeout(timer); });
        pump();
      });
    },
  }],
});
