import type { Analysis, Session } from '../core/types';
import { normalizeChecksum } from './checksum';
import {
  allowedSourceIds, buildSynthesisPrompt, reportedFindingIds, validateAndRenderDraft,
  type InferenceAdapter, type ModelDraft, type ModelStatus,
  type ModelWorkerRequest, type ModelWorkerResponse,
} from './contracts';

export type { InferenceAdapter, ModelDraft, ModelStatus, ModelRunMetrics } from './contracts';

type Pending = {
  resolve: (value: ModelDraft | undefined) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

function hasBrowserRuntime(): boolean {
  return typeof Worker !== 'undefined' && typeof navigator !== 'undefined' && 'gpu' in navigator;
}

class LocalModelAdapter implements InferenceAdapter {
  status: ModelStatus = hasBrowserRuntime()
    ? { phase: 'idle', message: 'Optional model is not loaded. Reference mode is ready.' }
    : { phase: 'unavailable', message: 'WebGPU workers are unavailable. Reference mode remains available.' };
  private worker: Worker | null = null;
  private callback?: (status: ModelStatus) => void;
  private requestId = 0;
  private generation = 0;
  private pending = new Map<number, Pending>();

  private setStatus(status: ModelStatus) {
    this.status = status;
    this.callback?.(status);
  }

  private terminate(message: string) {
    this.worker?.terminate();
    this.worker = null;
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error(message));
    }
    this.pending.clear();
  }

  private startWorker() {
    // Vite serves source workers as modules during development. Its production
    // worker bundle is an IIFE, so run that as a classic worker: LiteRT's loader
    // can then use importScripts without its module-worker JavaScript-eval
    // fallback, which the production CSP correctly forbids.
    const worker = import.meta.env.DEV
      ? new Worker(new URL('./model.worker.ts', import.meta.url), { type: 'module', name: 'docinabox-model' })
      : new Worker(new URL('./model.worker.ts', import.meta.url), { type: 'classic', name: 'docinabox-model' });
    worker.onmessage = (event: MessageEvent<ModelWorkerResponse>) => {
      if (this.worker !== worker) return;
      const response = event.data;
      if (response.type === 'status') {
        if (this.pending.has(response.id)) this.setStatus(response.status);
        return;
      }
      const pending = this.pending.get(response.id);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pending.delete(response.id);
      if (response.type === 'error') {
        this.setStatus({ phase: 'error', message: response.message });
        pending.reject(new Error(response.message));
        // Drop the whole worker after a runtime/validation error. This also
        // releases GPU buffers and prevents an ambiguous engine being reused.
        this.terminate('Model worker stopped after an error.');
      } else {
        this.setStatus({ phase: 'ready', message: 'Local model loaded. Structured drafts require human review.' });
        pending.resolve(response.type === 'draft' ? response.draft : undefined);
      }
    };
    worker.onerror = () => {
      if (this.worker !== worker) return;
      const message = 'The model worker failed. Reference mode remains available.';
      this.setStatus({ phase: 'error', message });
      this.terminate(message);
    };
    worker.onmessageerror = () => {
      if (this.worker !== worker) return;
      const message = 'The model worker returned an unreadable message. Reference mode remains available.';
      this.setStatus({ phase: 'error', message });
      this.terminate(message);
    };
    this.worker = worker;
  }

  private request(message: ModelWorkerRequest, timeoutMs: number): Promise<ModelDraft | undefined> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const reason = 'The local model exceeded its time limit. Reference mode remains available.';
        this.setStatus({ phase: 'error', message: reason });
        this.terminate(reason);
      }, timeoutMs);
      this.pending.set(message.id, { resolve, reject, timer });
      try {
        if (!this.worker) throw new Error('The model worker is unavailable.');
        this.worker.postMessage(message);
      } catch {
        const reason = 'The model could not be sent to its local worker.';
        this.setStatus({ phase: 'error', message: reason });
        this.terminate(reason);
      }
    });
  }

  async initialize(file: File, expectedSha256: string, onStatus?: (status: ModelStatus) => void): Promise<void> {
    const generation = ++this.generation;
    this.callback = onStatus;
    this.terminate('A new model initialization replaced the previous operation.');
    try {
      if (!hasBrowserRuntime()) throw new Error('This browser does not offer WebGPU workers. Use reference mode.');
      const digest = normalizeChecksum(expectedSha256);
      if (!file.name.toLowerCase().endsWith('.litertlm')) throw new Error('Select a local .litertlm model file.');
      if (file.size === 0 || file.size > 10 * 1024 ** 3) throw new Error('Model size must be between 1 byte and 10 GiB.');
      const runtimeBase = new URL('runtime/', new URL(import.meta.env.BASE_URL, document.baseURI)).href;
      this.setStatus({ phase: 'verifying', message: 'Checking the model against your supplied SHA-256 digest…', progress: 0 });
      this.startWorker();
      await this.request({ id: ++this.requestId, type: 'initialize', file, expectedSha256: digest, runtimeBase }, 5 * 60_000);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Model initialization failed.';
      if (generation === this.generation) this.setStatus({ phase: 'error', message });
      throw error;
    }
  }

  async summarize(session: Session, analysis: Analysis): Promise<ModelDraft> {
    if (this.status.phase !== 'ready') throw new Error('Load a local model before requesting a draft.');
    // Validate boundaries before sending any data to the worker.
    buildSynthesisPrompt(session, analysis);
    this.setStatus({ phase: 'generating', message: 'Organizing the existing synthetic history on this device…' });
    const draft = await this.request({ id: ++this.requestId, type: 'summarize', session, analysis }, 90_000);
    if (!draft) throw new Error('The model did not return a structured draft.');
    return draft;
  }

  dispose() {
    this.generation++;
    this.terminate('The local model was unloaded.');
    this.setStatus(hasBrowserRuntime()
      ? { phase: 'idle', message: 'Model unloaded. Reference mode is ready.' }
      : { phase: 'unavailable', message: 'WebGPU workers are unavailable. Reference mode remains available.' });
  }
}

export function createLocalModelAdapter(): InferenceAdapter { return new LocalModelAdapter(); }

/** Explicit test/simulation adapter. The application never selects this automatically. */
export class MockInferenceAdapter implements InferenceAdapter {
  status: ModelStatus = { phase: 'idle', message: 'MOCK adapter. No model execution.' };
  async initialize(_file: File, _expectedSha256: string, onStatus?: (status: ModelStatus) => void) {
    this.status = { phase: 'ready', message: 'MOCK adapter ready. No model ran.' };
    onStatus?.(this.status);
  }
  async summarize(session: Session, analysis: Analysis): Promise<ModelDraft> {
    return validateAndRenderDraft(JSON.stringify({
      findingIds: reportedFindingIds(session),
      sourceIds: allowedSourceIds(analysis),
      abstain: true,
    }), session, analysis, 'mock');
  }
  dispose() { this.status = { phase: 'idle', message: 'MOCK adapter unloaded.' }; }
}

export function createMockAdapter(): InferenceAdapter { return new MockInferenceAdapter(); }
