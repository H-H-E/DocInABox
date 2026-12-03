import { createSHA256 } from 'hash-wasm';
import type { ModelSpec } from './catalog';
import {
  isProviderDownload, makeStatus, markerMatches, normalizeAccessToken, validateDownloadResponse,
  validateModelSpec, writeAll, type ByteStore, type InstallRequest, type InstallResponse,
  type InstallStatus, type InstalledMarker,
} from './protocol';

interface SyncHandle extends ByteStore { close(): void; }
type SyncFileHandle = FileSystemFileHandle & { createSyncAccessHandle(): Promise<SyncHandle> };
const scope = globalThis as unknown as { onmessage: ((event: MessageEvent<InstallRequest>) => void) | null; postMessage(message: InstallResponse): void };
const DIRECTORY = 'docinabox-models';
const PARTIAL = 'model.part';
const MARKER = 'installed.json';
const CHUNK_BYTES = 4 * 1024 * 1024;
let active = false;
let activeId = 0;
let paused = false;
let aborter: AbortController | null = null;
let lastStatus: InstallStatus | null = null;
let lastSent = 0;

function emit(id: number, status: InstallStatus, force = false): void {
  lastStatus = status;
  const now = performance.now();
  if (force || now - lastSent >= 250) { lastSent = now; scope.postMessage({ id, type: 'status', status }); }
}
const tick = () => new Promise<void>(resolve => setTimeout(resolve, 0));
function checkPaused(): void { if (paused) throw new DOMException('Paused', 'AbortError'); }

async function modelDirectory(spec: ModelSpec, create = false): Promise<FileSystemDirectoryHandle | null> {
  try {
    const root = await navigator.storage.getDirectory();
    const directory = await root.getDirectoryHandle(DIRECTORY, { create });
    return await directory.getDirectoryHandle(spec.sha256, { create });
  } catch (error) {
    if (!create && error instanceof DOMException && error.name === 'NotFoundError') return null;
    throw error;
  }
}

async function readState(spec: ModelSpec): Promise<{ status: InstallStatus; file: File | null }> {
  const directory = await modelDirectory(spec);
  if (!directory) return { status: makeStatus(spec, 'idle', 'MedGemma is not installed in this browser yet.'), file: null };
  let file: File;
  try { file = await (await directory.getFileHandle(PARTIAL)).getFile(); }
  catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return { status: makeStatus(spec, 'idle', 'MedGemma is not installed in this browser yet.'), file: null };
    throw error;
  }
  let marker: unknown = null;
  try {
    const stored = await (await directory.getFileHandle(MARKER)).getFile();
    if (stored.size <= 2048) marker = JSON.parse(await stored.text());
  } catch { /* An absent/corrupted marker never makes bytes executable as an installed model. */ }
  if (markerMatches(marker, spec, file.size)) {
    const retained = new File([file], spec.filename, { type: 'application/octet-stream', lastModified: file.lastModified });
    return { status: makeStatus(spec, 'installed', 'Verified MedGemma checkpoint is saved on this device. Load it when needed.', spec.bytes), file: retained };
  }
  if (file.size > spec.bytes) return { status: makeStatus(spec, 'error', 'Stored bytes exceed the pinned checkpoint size. Remove this stored copy before trying again.'), file: null };
  return { status: makeStatus(spec, file.size ? 'paused' : 'idle', file.size
    ? 'A partial or unverified checkpoint is saved. Resume to finish and verify it.'
    : 'MedGemma is not installed in this browser yet.', file.size), file: null };
}

async function deleteMarker(directory: FileSystemDirectoryHandle): Promise<void> {
  try { await directory.removeEntry(MARKER); }
  catch (error) { if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error; }
}

async function saveMarker(directory: FileSystemDirectoryHandle, spec: ModelSpec): Promise<void> {
  const marker: InstalledMarker = { version: 1, modelId: spec.id, revision: spec.revision, sha256: spec.sha256, bytes: spec.bytes, verifiedAt: new Date().toISOString() };
  const writable = await (await directory.getFileHandle(MARKER, { create: true })).createWritable();
  try { await writable.write(JSON.stringify(marker)); await writable.close(); }
  catch (error) { await writable.abort().catch(() => undefined); throw error; }
}

async function checkSpace(remaining: number): Promise<void> {
  const estimate = await navigator.storage.estimate();
  if (estimate.quota !== undefined && estimate.usage !== undefined &&
      estimate.quota - estimate.usage < remaining + 64 * 1024 * 1024) {
    throw new Error('There is not enough browser storage for this model. Free space or import a local file without retaining a browser copy.');
  }
}

async function transfer(message: Extract<InstallRequest, { type: 'download' | 'import' }>): Promise<InstallStatus> {
  const { spec, id } = message;
  const existing = await readState(spec);
  if (existing.file) return existing.status;
  if (existing.status.phase === 'error') throw new Error(existing.status.message);
  if (message.type === 'import' && message.file.size !== spec.bytes) throw new Error('This file size does not match the pinned MedGemma checkpoint.');
  const directory = (await modelDirectory(spec, true))!;
  const fileHandle = await directory.getFileHandle(PARTIAL, { create: true }) as SyncFileHandle;
  if (typeof fileHandle.createSyncAccessHandle !== 'function') {
    throw new Error('This browser cannot stream a model into OPFS. Use the direct local-file loading option.');
  }
  // This is a bounded binary write, not createWritable()'s multi-gigabyte transactional clone.
  const store = await fileHandle.createSyncAccessHandle();
  let offset = store.getSize();
  let verified = false;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let hash: Awaited<ReturnType<typeof createSHA256>>;
  try {
    hash = await createSHA256();
    hash.init();
    await deleteMarker(directory);
    if (message.type === 'import') { store.truncate(0); offset = 0; }
    await checkSpace(spec.bytes - offset);
    emit(id, makeStatus(spec, 'checking', offset ? 'Checking saved bytes before resuming the download…' : 'Preparing local model storage…', offset), true);
    // Rehash the existing prefix before appending: a saved offset is never treated as trusted content.
    const buffer = new Uint8Array(CHUNK_BYTES);
    for (let position = 0; position < offset;) {
      checkPaused();
      const count = store.read(buffer.subarray(0, Math.min(buffer.length, offset - position)), { at: position });
      if (!Number.isInteger(count) || count <= 0) throw new Error('The saved partial file could not be read. Remove it before trying again.');
      hash.update(buffer.subarray(0, count)); position += count;
      emit(id, makeStatus(spec, 'checking', `Checking saved bytes before resuming (${Math.round(position / offset * 100)}%)…`, offset));
      await tick();
    }
    checkPaused();
    if (offset < spec.bytes) {
      if (message.type === 'download') {
        const headers: Record<string, string> = {};
        if (isProviderDownload(spec)) headers.Authorization = `Bearer ${normalizeAccessToken(message.token)}`;
        if (offset) headers.Range = `bytes=${offset}-`;
        aborter = new AbortController();
        let response: Response;
        try {
          response = await fetch(spec.downloadUrl, { method: 'GET', headers, credentials: 'omit', redirect: 'follow', cache: 'no-store', signal: aborter.signal });
        } finally {
          // Never persist, include in URLs, repeat on redirected hosts, or echo the credential.
          message.token = ''; delete headers.Authorization;
        }
        const range = validateDownloadResponse(response, offset, spec.bytes);
        if (range.restart) { store.truncate(0); offset = 0; hash = await createSHA256(); hash.init(); }
        if (!response.body) throw new Error('The browser did not provide a model download stream. Import the official file instead.');
        reader = response.body.getReader();
      } else reader = message.file.stream().getReader();
      let lastFlush = offset;
      while (true) {
        checkPaused();
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;
        offset = writeAll(store, value, offset, spec.bytes);
        hash.update(value);
        if (offset - lastFlush >= CHUNK_BYTES) { store.flush(); lastFlush = offset; }
        emit(id, makeStatus(spec, 'downloading', message.type === 'import' ? 'Saving and checking the official model on this device…' : 'Downloading MedGemma directly from its model provider…', offset));
      }
    }
    checkPaused();
    if (offset !== spec.bytes) throw new Error('The download ended before all model bytes arrived. Your partial file is saved; resume to continue.');
    store.flush();
    emit(id, makeStatus(spec, 'verifying', 'Checking the complete checkpoint against the pinned SHA-256…', offset), true);
    if (hash.digest('hex') !== spec.sha256) {
      store.truncate(0); store.flush(); offset = 0;
      throw new Error('Model checksum mismatch. The corrupted downloaded copy was discarded.');
    }
    verified = true;
  } finally {
    if (reader) { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
    aborter?.abort();
    aborter = null;
    if (message.type === 'download') message.token = '';
    try { store.flush(); } finally { store.close(); }
    if (!verified) emit(id, makeStatus(spec, paused ? 'paused' : 'error', paused ? 'Download paused. Saved bytes will be verified again when you resume.' : 'Installation did not finish. Only a complete verified checkpoint can be loaded.', offset), true);
  }
  // Publish the small completion marker only after the binary is fully written,
  // closed and verified. A crash before this step leaves an unverified partial.
  checkPaused();
  await saveMarker(directory, spec);
  return makeStatus(spec, 'installed', 'Verified MedGemma checkpoint is saved on this device. Load it to prepare local inference.', spec.bytes);
}

const KNOWN_ERRORS = new Set([
  'Another tab is changing the stored model. Wait for it to finish or pause it there.',
  'Stored bytes exceed the pinned checkpoint size. Remove this stored copy before trying again.',
  'This file size does not match the pinned MedGemma checkpoint.',
  'This browser cannot stream a model into OPFS. Use the direct local-file loading option.',
  'There is not enough browser storage for this model. Free space or import a local file without retaining a browser copy.',
  'The saved partial file could not be read. Remove it before trying again.',
  'The browser did not provide a model download stream. Import the official file instead.',
  'The download ended before all model bytes arrived. Your partial file is saved; resume to continue.',
  'Model checksum mismatch. The corrupted downloaded copy was discarded.',
  'Hugging Face denied access. Accept this model’s terms in your own account, then use a read token authorized for the model.',
  'The model provider did not return a complete downloadable response. Try again later.',
  'The model response used unsupported content encoding. Import the official local file instead.',
  'The provider returned an unverifiable byte range. The saved partial file was not appended.',
  'The provider returned a file size that does not match the pinned checkpoint.',
  'The response exceeded the pinned checkpoint size.',
  'The device could not save the downloaded bytes.',
]);

scope.onmessage = event => {
  const message = event.data;
  if (message.type === 'pause') {
    if (active && message.id === activeId) { paused = true; aborter?.abort(); }
    return;
  }
  if (active) { scope.postMessage({ id: message.id, type: 'error', status: makeStatus(message.spec, 'error', 'A model storage operation is already running.') }); return; }
  active = true; activeId = message.id; paused = false; lastSent = 0;
  lastStatus = makeStatus(message.spec, 'checking', 'Checking model storage…');
  void (async () => {
    validateModelSpec(message.spec);
    const result = await navigator.locks.request(`docinabox-model-${message.spec.sha256}`, { mode: 'exclusive', ifAvailable: true }, async lock => {
      if (!lock) throw new Error('Another tab is changing the stored model. Wait for it to finish or pause it there.');
      if (message.type === 'download' || message.type === 'import') return { status: await transfer(message) };
      if (message.type === 'remove') {
        const root = await navigator.storage.getDirectory();
        try { const directory = await root.getDirectoryHandle(DIRECTORY); await directory.removeEntry(message.spec.sha256, { recursive: true }); }
        catch (error) { if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error; }
        return { status: makeStatus(message.spec, 'idle', 'Stored model and partial download removed. Reference mode remains available.') };
      }
      const stored = await readState(message.spec);
      return { status: stored.status, ...(message.type === 'get-file' ? { file: stored.file } : {}) };
    });
    scope.postMessage({ id: message.id, type: 'done', ...result });
  })().catch((error: unknown) => {
    const previous = lastStatus!;
    if (paused) {
      scope.postMessage({ id: message.id, type: 'done', status: makeStatus(message.spec, 'paused', 'Download paused. Saved bytes will be verified again when you resume.', previous.receivedBytes) });
      return;
    }
    const raw = error instanceof Error ? error.message : '';
    const messageText = KNOWN_ERRORS.has(raw) ? raw : error instanceof DOMException && error.name === 'QuotaExceededError'
      ? 'Browser storage is full. Saved partial bytes remain available; free space before resuming.'
      : 'Installation could not finish. Check your connection, browser storage, and model access, then resume or import the official file.';
    scope.postMessage({ id: message.id, type: 'error', status: makeStatus(message.spec, 'error', messageText, previous.receivedBytes) });
  }).finally(() => { active = false; activeId = 0; aborter = null; });
};
