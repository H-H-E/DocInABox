import { createModelInstaller, type InstallStatus, type ModelInstaller } from '../../src/models/installer';
import type { ModelSpec } from '../../src/models/catalog';

let installer: ModelInstaller | null = null;
let spec: ModelSpec | null = null;
let running = false;
let failure: string | null = null;
let history: InstallStatus[] = [];
const violations: string[] = [];
document.addEventListener('securitypolicyviolation', event => violations.push(event.violatedDirective));

const digest = async (file: Blob) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())))
  .map(byte => byte.toString(16).padStart(2, '0')).join('');

function required(): ModelInstaller {
  if (!installer) throw new Error('Configure the fixture first.');
  return installer;
}

async function savedDirectory(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  return (await root.getDirectoryHandle('docinabox-models')).getDirectoryHandle(spec!.sha256);
}

const harness = {
  configure(value: ModelSpec) {
    installer?.dispose();
    spec = value;
    installer = createModelInstaller(value);
    running = false; failure = null; history = [];
  },
  start(token: string, pauseAfter = 0) {
    running = true; failure = null;
    let requestedPause = false;
    void required().download(token, status => {
      history.push({ ...status });
      if (pauseAfter && !requestedPause && status.phase === 'downloading' && status.receivedBytes >= pauseAfter) {
        requestedPause = true;
        required().pause();
      }
    }).catch(error => { failure = error instanceof Error ? error.message : String(error); })
      .finally(() => { running = false; });
  },
  importBytes(bytes: number[]) {
    running = true; failure = null;
    const file = new File([new Uint8Array(bytes)], spec!.filename, { type: 'application/octet-stream' });
    void required().importFile(file, status => history.push({ ...status }))
      .catch(error => { failure = error instanceof Error ? error.message : String(error); })
      .finally(() => { running = false; });
  },
  result() { return { running, failure, status: { ...required().status }, history: [...history], violations: [...violations] }; },
  inspect: () => required().inspect(),
  pause: () => required().pause(),
  remove: () => required().remove(),
  async file() {
    const file = await required().getFile();
    return file ? { name: file.name, size: file.size, sha256: await digest(file) } : null;
  },
  async corruptSavedPrefix() {
    // Test-only corruption of the tiny fixture establishes that resume hashes
    // previously saved bytes. Production storage remains untouched by helpers.
    const handle = await (await savedDirectory()).getFileHandle('model.part');
    const first = new Uint8Array(await (await handle.getFile()).slice(0, 1).arrayBuffer())[0];
    const writable = await handle.createWritable({ keepExistingData: true });
    await writable.write(new Uint8Array([first ^ 0xff]));
    await writable.close();
  },
  async storage(secret: string) {
    type Entry = { path: string; bytes: number; containsSecret: boolean; metadata: string | null };
    const files: Entry[] = [];
    const walk = async (directory: FileSystemDirectoryHandle, path: string) => {
      const iterable = directory as FileSystemDirectoryHandle & { entries(): AsyncIterableIterator<[string, FileSystemHandle]> };
      for await (const [name, handle] of iterable.entries()) {
        if (handle.kind === 'directory') await walk(handle as FileSystemDirectoryHandle, `${path}${name}/`);
        else {
          const file = await (handle as FileSystemFileHandle).getFile();
          const text = await file.text();
          files.push({ path: `${path}${name}`, bytes: file.size, containsSecret: text.includes(secret), metadata: name.endsWith('.json') ? text : null });
        }
      }
    };
    await walk(await navigator.storage.getDirectory(), '');
    return {
      files, localStorage: { ...localStorage }, sessionStorage: { ...sessionStorage },
      cacheNames: await caches.keys(), databaseNames: (await indexedDB.databases()).map(database => database.name),
    };
  },
};

export type ModelHarness = typeof harness;
declare global { interface Window { modelHarness: ModelHarness; } }
window.modelHarness = harness;
