import { Backend, Engine, SamplerType, loadLiteRtLm } from '@litert-lm/core';
import type { Conversation } from '@litert-lm/core';
import { verifyModelChecksum } from './checksum';
import {
  MODEL_SYSTEM_PROMPT, buildSynthesisPrompt, validateAndRenderDraft,
  type ModelDraft, type ModelWorkerRequest, type ModelWorkerResponse,
} from './contracts';

// Deliberately no network model loader, remote endpoint, tool executor, or credentials.
const scope = globalThis as unknown as {
  postMessage: (message: ModelWorkerResponse) => void;
  onmessage: ((event: MessageEvent<ModelWorkerRequest>) => void) | null;
  Module?: { locateFile: (filename: string) => string };
};
let engine: Engine | null = null;
let checkpointSha256 = '';
let busy = false;

const finite = (value: number | undefined): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

async function run(message: ModelWorkerRequest) {
  if (message.type === 'initialize') {
    checkpointSha256 = await verifyModelChecksum(message.file, message.expectedSha256, (progress) => {
      scope.postMessage({ id: message.id, type: 'status', status: {
        phase: 'verifying', message: 'Checking model integrity against the pinned checkpoint digest…', progress,
      } });
    });
    scope.postMessage({ id: message.id, type: 'status', status: {
      phase: 'loading', message: 'Initializing the local WebGPU runtime. This may take a few minutes.',
    } });
    const base = new URL(message.runtimeBase);
    if (base.origin !== location.origin) throw new Error('Runtime files must be served from this app’s origin.');
    // Emscripten otherwise resolves the .wasm beside the worker's own URL,
    // which lives in /assets/ after bundling. Its documented Module.locateFile
    // hook pins all companion files to the self-hosted runtime directory.
    scope.Module = { locateFile: (filename) => new URL(filename, base).href };
    await loadLiteRtLm(base.href, { identifyGpuWithWebGl: false });
    engine = await Engine.create({
      model: message.file,
      backend: Backend.GPU,
      mainExecutorSettings: { maxNumTokens: 8192 },
      benchmarkEnabled: true,
      identifyGpuWithWebGl: false,
      // Vision and audio are intentionally omitted, so their encoders stay disabled.
    });
    scope.postMessage({ id: message.id, type: 'ready' });
    return;
  }
  if (!engine) throw new Error('The local model has not initialized.');
  let conversation: Conversation | null = null;
  let completedDraft: ModelDraft | null = null;
  try {
    conversation = await engine.createConversation({
      preface: {
        messages: [{ role: 'system', content: MODEL_SYSTEM_PROMPT }],
        extra_context: { enable_thinking: false },
      },
      sessionConfig: {
        maxOutputTokens: 768,
        samplerParams: { type: SamplerType.GREEDY },
        visionModalityEnabled: false,
        audioModalityEnabled: false,
      },
      filterChannelContentFromKvCache: true,
    });
    const startedAt = performance.now();
    let firstTokenMs: number | null = null;
    let raw = '';
    let finished = false;
    const reader = conversation.sendMessageStreaming(buildSynthesisPrompt(message.session, message.analysis)).getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value.tool_calls?.length) throw new Error('A tool call was returned and rejected.');
        if (value.finish_reason === 'max_tokens') throw new Error('The model context was exhausted. The draft was discarded.');
        if (value.finish_reason === 'stop') finished = true;
        const text = typeof value.content === 'string' ? value.content :
          (value.content ?? []).filter((part) => part.type === 'text').map((part) => part.text).join('');
        if (text) {
          firstTokenMs ??= performance.now() - startedAt;
          raw += text;
        }
        if (raw.length > 20_000) throw new Error('The model response exceeded its size limit.');
      }
    } catch (error) {
      await reader.cancel().catch(() => undefined);
      throw error;
    } finally { reader.releaseLock(); }
    if (!finished) throw new Error('The model response ended without a complete turn.');
    const draft = validateAndRenderDraft(raw, message.session, message.analysis);
    const benchmark = await conversation.getBenchmarkInfo().catch(() => null);
    draft.metrics = {
      runtime: '@litert-lm/core@0.20.1', checkpointSha256,
      durationMs: performance.now() - startedAt,
      timeToFirstTokenMs: firstTokenMs,
      prefillTokensPerSecond: finite(benchmark?.lastPrefillTokensPerSecond),
      decodeTokensPerSecond: finite(benchmark?.lastDecodeTokensPerSecond),
      outputTokens: finite(benchmark?.lastDecodeTokenCount),
      peakMemoryBytes: null,
      energyJoules: null,
    };
    completedDraft = draft;
  } finally {
    if (conversation) await conversation.delete();
  }
  // Report readiness only after the previous conversation has released its
  // executor. Otherwise a quick second request could race with cleanup.
  if (completedDraft) scope.postMessage({ id: message.id, type: 'draft', draft: completedDraft });
}

scope.onmessage = (event) => {
  const message = event.data;
  if (busy) {
    scope.postMessage({ id: message.id, type: 'error', message: 'The model is already working. Try again after it finishes.' });
    return;
  }
  busy = true;
  void run(message).catch((error: unknown) => {
    // Never echo patient/model text in error messages. Only controlled error
    // messages are exposed; runtime messages can contain prompts or model paths.
    const text = error instanceof Error ? error.message : '';
    const known = [
      'Model SHA-256 does not match. Nothing was loaded.',
      'The selected model file is empty.',
      'The model response was not a single JSON object.',
      'The model response did not match the facts-only schema.',
      'The draft added, duplicated, or omitted a reported finding.',
      'The draft contained a duplicate or unavailable source identifier.',
      'The draft omitted an independent safety reference.',
      'The model context was exhausted. The draft was discarded.',
      'The model response ended without a complete turn.',
      'The model response exceeded its size limit.',
      'A tool call was returned and rejected.',
    ];
    scope.postMessage({ id: message.id, type: 'error', message: known.includes(text) ? text :
      'The local model could not finish. Check browser support, memory, and runtime installation. Reference mode remains available.' });
  }).finally(() => { busy = false; });
};
