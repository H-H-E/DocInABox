import { MEDGEMMA, type ModelSpec } from './catalog';

export interface ModelSource { spec: ModelSpec; kind: 'huggingface' | 'bundled'; }

/** A local manifest can choose delivery location, never a different checkpoint. */
export function validateBundledSource(value: unknown, baseUrl: string): ModelSource {
  if (!value || typeof value !== 'object') throw new Error('Invalid supplied model manifest');
  const manifest = value as Record<string, unknown>;
  for (const key of ['id', 'repository', 'revision', 'filename', 'bytes', 'sha256'] as const) {
    if (manifest[key] !== MEDGEMMA[key]) throw new Error('Supplied model does not match the pinned official checkpoint');
  }
  // Ignore supplied URLs entirely. Only our own fixed model path is allowed.
  const downloadUrl = new URL(`models/${MEDGEMMA.filename}`, baseUrl).href;
  return { kind: 'bundled', spec: { ...MEDGEMMA, downloadUrl } };
}

export async function resolveModelSource(): Promise<ModelSource> {
  const fallback: ModelSource = { kind: 'huggingface', spec: MEDGEMMA };
  const base = new URL(import.meta.env.BASE_URL, document.baseURI);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(new URL('models/manifest.json', base), { signal: controller.signal, credentials: 'omit', cache: 'no-store' });
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return fallback;
    const length = Number(response.headers.get('content-length') ?? 0);
    if (length > 4096) return fallback;
    if (!response.body) return fallback;
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        received += value.byteLength;
        if (received > 4096) return fallback;
        chunks.push(value);
      }
    } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
    const bytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return validateBundledSource(JSON.parse(new TextDecoder().decode(bytes)), base.href);
  } catch { return fallback; }
  finally { clearTimeout(timeout); }
}
