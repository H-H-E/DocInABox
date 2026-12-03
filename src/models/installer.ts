import { MEDGEMMA, type ModelSpec } from './catalog';
import { isProviderDownload, makeStatus, normalizeAccessToken, validateModelSpec, type InstallRequest, type InstallResponse, type InstallStatus, type ModelInstaller } from './protocol';

export type { InstallStatus, ModelInstaller } from './protocol';

type Pending = { resolve: (response: Extract<InstallResponse, { type: 'done' }>) => void; reject: (error: Error) => void };

class PersistentModelInstaller implements ModelInstaller {
  status: InstallStatus;
  private worker: Worker | null = null;
  private id = 0;
  private pending: Pending | null = null;
  private onStatus?: (status: InstallStatus) => void;
  private activeId = 0;
  private transferring = false;

  constructor(private spec: ModelSpec) {
    validateModelSpec(spec);
    const available = typeof Worker !== 'undefined' && typeof navigator !== 'undefined' &&
      Boolean(navigator.storage?.getDirectory) && Boolean(navigator.locks);
    this.status = makeStatus(spec, available ? 'idle' : 'unavailable', available
      ? 'MedGemma is not installed in this browser yet.'
      : 'Persistent model storage requires a browser with OPFS and Web Locks. You can still load a local file.');
  }

  private setStatus(status: InstallStatus) {
    this.status = status;
    this.onStatus?.(status);
  }

  private ensureWorker() {
    if (this.status.phase === 'unavailable') throw new Error(this.status.message);
    if (this.worker) return;
    const worker = new Worker(new URL('./install.worker.ts', import.meta.url), { type: 'module', name: 'docinabox-model-installer' });
    this.worker = worker;
    worker.onmessage = (event: MessageEvent<InstallResponse>) => {
      if (this.worker !== worker || event.data.id !== this.activeId) return;
      const response = event.data;
      this.setStatus(response.status);
      if (response.type === 'status') return;
      const pending = this.pending;
      this.pending = null;
      this.transferring = false;
      if (response.type === 'error') pending?.reject(new Error(response.status.message));
      else pending?.resolve(response);
      this.onStatus = undefined;
    };
    worker.onerror = worker.onmessageerror = () => {
      if (this.worker !== worker) return;
      const message = 'The model installer stopped. Any saved partial download can be resumed; reference mode remains available.';
      this.setStatus(makeStatus(this.spec, 'error', message, this.status.receivedBytes));
      this.pending?.reject(new Error(message));
      this.pending = null;
      this.transferring = false;
      this.worker.terminate();
      this.worker = null;
      this.onStatus = undefined;
    };
  }

  private request(input: Omit<Extract<InstallRequest, { type: 'download' }>, 'id' | 'spec'> |
    Omit<Extract<InstallRequest, { type: 'import' }>, 'id' | 'spec'> |
    { type: 'inspect' | 'get-file' | 'remove' }, callback?: (status: InstallStatus) => void): Promise<Extract<InstallResponse, { type: 'done' }>> {
    if (this.pending) return Promise.reject(new Error('A model storage operation is already running. Pause it before changing the stored model.'));
    this.ensureWorker();
    this.transferring = input.type === 'download' || input.type === 'import';
    this.onStatus = callback;
    this.activeId = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject };
      try { this.worker!.postMessage({ ...input, spec: this.spec, id: this.activeId } satisfies InstallRequest); }
      catch {
        this.pending = null;
        this.transferring = false;
        this.onStatus = undefined;
        reject(new Error('The browser could not start the model storage operation.'));
      }
    });
  }

  async inspect(): Promise<InstallStatus> {
    if (this.pending || this.status.phase === 'unavailable') return this.status;
    return (await this.request({ type: 'inspect' })).status;
  }

  async download(token: string, callback?: (status: InstallStatus) => void): Promise<void> {
    const accessToken = isProviderDownload(this.spec) ? normalizeAccessToken(token) : '';
    await this.request({ type: 'download', token: accessToken }, callback);
  }

  async importFile(file: File, callback?: (status: InstallStatus) => void): Promise<void> {
    if (file.size !== this.spec.bytes) throw new Error('This file size does not match the pinned MedGemma checkpoint.');
    await this.request({ type: 'import', file }, callback);
  }

  async getFile(): Promise<File | null> { return (await this.request({ type: 'get-file' })).file ?? null; }

  pause(): void {
    if (this.transferring && this.worker) this.worker.postMessage({ id: this.activeId, type: 'pause' } satisfies InstallRequest);
  }

  async remove(): Promise<void> { await this.request({ type: 'remove' }); }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.pending?.reject(new Error('Model installation was stopped. Any saved partial file can be resumed.'));
    this.pending = null;
    this.transferring = false;
    this.onStatus = undefined;
  }
}

export function createModelInstaller(spec: ModelSpec = MEDGEMMA): ModelInstaller {
  return new PersistentModelInstaller(spec);
}
