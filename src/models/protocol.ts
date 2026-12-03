import type { ModelSpec } from './catalog';

export interface InstallStatus {
  phase: 'idle' | 'checking' | 'downloading' | 'paused' | 'verifying' | 'installed' | 'error' | 'unavailable';
  message: string;
  receivedBytes: number;
  totalBytes: number;
  progress: number;
  persisted?: boolean;
}

export interface ModelInstaller {
  status: InstallStatus;
  inspect(): Promise<InstallStatus>;
  download(token: string, onStatus?: (status: InstallStatus) => void): Promise<void>;
  importFile(file: File, onStatus?: (status: InstallStatus) => void): Promise<void>;
  getFile(): Promise<File | null>;
  pause(): void;
  remove(): Promise<void>;
  dispose(): void;
}

export type InstallRequest =
  | { id: number; type: 'inspect' | 'get-file' | 'remove'; spec: ModelSpec }
  | { id: number; type: 'download'; spec: ModelSpec; token: string }
  | { id: number; type: 'import'; spec: ModelSpec; file: File }
  | { id: number; type: 'pause' };
export type InstallResponse =
  | { id: number; type: 'status'; status: InstallStatus }
  | { id: number; type: 'done'; status: InstallStatus; file?: File | null }
  | { id: number; type: 'error'; status: InstallStatus };

export interface InstalledMarker {
  version: 1;
  modelId: string;
  revision: string;
  sha256: string;
  bytes: number;
  verifiedAt: string;
}

export function validateModelSpec(spec: ModelSpec): void {
  if (!/^[a-z0-9][a-z0-9-]{0,80}$/.test(spec.id) ||
      !/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(spec.repository) ||
      !/^[a-f0-9]{40}$/.test(spec.revision) || !/^[a-f0-9]{64}$/.test(spec.sha256) ||
      !/^[A-Za-z0-9][A-Za-z0-9._-]*\.litertlm$/.test(spec.filename) ||
      !Number.isSafeInteger(spec.bytes) || spec.bytes < 1 || spec.bytes > 10 * 1024 ** 3) {
    throw new Error('The model catalog entry is invalid.');
  }
  const expected = `https://huggingface.co/${spec.repository}/resolve/${spec.revision}/${spec.filename}`;
  const url = new URL(spec.downloadUrl);
  const local = typeof location !== 'undefined' && url.origin === location.origin &&
    ['http:', 'https:'].includes(url.protocol) && url.pathname.endsWith(`/models/${spec.filename}`) &&
    !url.username && !url.password && !url.search && !url.hash;
  if (spec.downloadUrl !== expected && !local) throw new Error('Model downloads must use the pinned Hugging Face URL or the app’s own model directory.');
}

export function isProviderDownload(spec: ModelSpec): boolean { return new URL(spec.downloadUrl).origin === 'https://huggingface.co'; }

export function normalizeAccessToken(value: string): string {
  const token = value.trim();
  if (!/^hf_[A-Za-z0-9]{8,250}$/.test(token)) {
    throw new Error('Enter a Hugging Face read token with access to this gated model.');
  }
  return token;
}

export function markerMatches(value: unknown, spec: ModelSpec, actualSize: number): value is InstalledMarker {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<InstalledMarker>;
  return record.version === 1 && record.modelId === spec.id && record.revision === spec.revision &&
    record.sha256 === spec.sha256 && record.bytes === spec.bytes && actualSize === spec.bytes &&
    typeof record.verifiedAt === 'string' && Number.isFinite(Date.parse(record.verifiedAt));
}

export function makeStatus(spec: ModelSpec, phase: InstallStatus['phase'], message: string, receivedBytes = 0): InstallStatus {
  const received = Math.min(spec.bytes, Math.max(0, receivedBytes));
  return { phase, message, receivedBytes: received, totalBytes: spec.bytes, progress: received / spec.bytes };
}

/** All ranges refer to the exact pinned binary representation, never a decoded/compressed variant. */
export function validateDownloadResponse(response: Pick<Response, 'status' | 'headers'>, offset: number, total: number): { restart: boolean; start: number } {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset >= total) throw new Error('The saved download offset is invalid.');
  if (response.status === 401 || response.status === 403) {
    throw new Error('Hugging Face denied access. Accept this model’s terms in your own account, then use a read token authorized for the model.');
  }
  if (response.status !== 200 && response.status !== 206) throw new Error('The model provider did not return a complete downloadable response. Try again later.');
  const encoding = response.headers.get('content-encoding');
  if (encoding && encoding !== 'identity') throw new Error('The model response used unsupported content encoding. Import the official local file instead.');
  let start = 0;
  if (response.status === 206) {
    const range = response.headers.get('content-range')?.match(/^bytes (\d+)-(\d+)\/(\d+)$/);
    if (!range || Number(range[1]) !== offset || Number(range[2]) !== total - 1 || Number(range[3]) !== total) {
      throw new Error('The provider returned an unverifiable byte range. The saved partial file was not appended.');
    }
    start = offset;
  }
  const length = response.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) !== total - start)) {
    throw new Error('The provider returned a file size that does not match the pinned checkpoint.');
  }
  return { restart: offset > 0 && start === 0, start };
}

export interface ByteStore {
  getSize(): number;
  read(buffer: Uint8Array, options: { at: number }): number;
  write(buffer: Uint8Array, options: { at: number }): number;
  truncate(size: number): void;
  flush(): void;
}

/** OPFS may perform short writes; every received byte must be acknowledged before progressing. */
export function writeAll(store: ByteStore, bytes: Uint8Array, offset: number, total: number): number {
  if (offset + bytes.byteLength > total) throw new Error('The response exceeded the pinned checkpoint size.');
  let written = 0;
  while (written < bytes.length) {
    const count = store.write(bytes.subarray(written), { at: offset + written });
    if (!Number.isInteger(count) || count <= 0 || count > bytes.length - written) throw new Error('The device could not save the downloaded bytes.');
    written += count;
  }
  return offset + written;
}
