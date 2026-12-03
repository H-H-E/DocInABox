import test from 'node:test';
import assert from 'node:assert/strict';
import { MEDGEMMA } from '../src/models/catalog';
import { validateBundledSource } from '../src/models/source';
import {
  isProviderDownload, makeStatus, markerMatches, normalizeAccessToken,
  validateDownloadResponse, validateModelSpec, writeAll, type ByteStore,
} from '../src/models/protocol';

const response = (status: number, headers: Record<string, string> = {}) => ({ status, headers: new Headers(headers) });

test('a supplied manifest cannot replace the official artifact or redirect the model download', () => {
  const base = 'https://app.example/DocInABox/';
  const source = validateBundledSource({ ...MEDGEMMA, downloadUrl: 'https://untrusted.example/weights', pageUrl: 'https://untrusted.example' }, base);
  assert.equal(source.kind, 'bundled');
  assert.equal(source.spec.downloadUrl, base + 'models/' + MEDGEMMA.filename);
  assert.equal(source.spec.pageUrl, MEDGEMMA.pageUrl);
  for (const change of [{ id: 'other' }, { repository: 'other/model' }, { revision: 'a'.repeat(40) }, { filename: 'other.litertlm' }, { bytes: 12 }, { sha256: '0'.repeat(64) }]) {
    assert.throws(() => validateBundledSource({ ...MEDGEMMA, ...change }, base), /pinned official checkpoint/);
  }
  assert.throws(() => validateBundledSource(null, base), /Invalid/);
});

test('the installed model is pinned to exact provider identity, revision, bytes and digest', () => {
  validateModelSpec(MEDGEMMA);
  assert.equal(MEDGEMMA.bytes, 4_692_606_976);
  assert.equal(MEDGEMMA.sha256, '559f7104cf562b26d201019879ab3f122b5566817915bdb3b86099c3e6f4d793');
  assert.equal(isProviderDownload(MEDGEMMA), true);
  assert.throws(() => validateModelSpec({ ...MEDGEMMA, revision: 'main' }));
  assert.throws(() => validateModelSpec({ ...MEDGEMMA, filename: '../wrong.litertlm' }));
  assert.throws(() => validateModelSpec({ ...MEDGEMMA, bytes: Number.MAX_SAFE_INTEGER + 1 }));
  assert.throws(() => validateModelSpec({ ...MEDGEMMA, downloadUrl: 'https://example.com/model.litertlm' }));
  assert.throws(() => validateModelSpec({ ...MEDGEMMA, downloadUrl: MEDGEMMA.downloadUrl + '?token=secret' }));
});

test('tokens are validated without echoing secret material', () => {
  const token = 'hf_exampleReadToken12345678';
  assert.equal(normalizeAccessToken(` ${token} `), token);
  for (const invalid of ['password', `${token}\r\nOther: injected`, 'hf_', 'hf_' + 'x'.repeat(1000)]) {
    assert.throws(() => normalizeAccessToken(invalid), error => error instanceof Error && !error.message.includes(invalid));
  }
});

test('a bundled source is limited to the current app origin and never carries URL credentials', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { origin: 'https://app.example' } });
  t.after(() => { if (original) Object.defineProperty(globalThis, 'location', original); else Reflect.deleteProperty(globalThis, 'location'); });
  const bundled = { ...MEDGEMMA, downloadUrl: `https://app.example/DocInABox/models/${MEDGEMMA.filename}` };
  validateModelSpec(bundled);
  assert.equal(isProviderDownload(bundled), false);
  assert.throws(() => validateModelSpec({ ...bundled, downloadUrl: bundled.downloadUrl + '?token=secret' }));
  assert.throws(() => validateModelSpec({ ...bundled, downloadUrl: bundled.downloadUrl.replace('app.example', 'secret@app.example') }));
  assert.throws(() => validateModelSpec({ ...bundled, downloadUrl: bundled.downloadUrl.replace('app.example', 'other.example') }));
});

test('fresh downloads and complete resumed ranges preserve the exact byte offset', () => {
  assert.deepEqual(validateDownloadResponse(response(200, { 'content-length': '100' }), 0, 100), { restart: false, start: 0 });
  assert.deepEqual(validateDownloadResponse(response(206, { 'content-range': 'bytes 40-99/100', 'content-length': '60' }), 40, 100), { restart: false, start: 40 });
  // Numbers exceed 32-bit range for this model. No bitwise narrowing is allowed.
  const offset = 4_500_000_000;
  assert.deepEqual(validateDownloadResponse(response(206, {
    'content-range': `bytes ${offset}-${MEDGEMMA.bytes - 1}/${MEDGEMMA.bytes}`,
    'content-length': String(MEDGEMMA.bytes - offset),
  }), offset, MEDGEMMA.bytes), { restart: false, start: offset });
});

test('a server ignoring Range requires replacing, never appending, the saved prefix', () => {
  assert.deepEqual(validateDownloadResponse(response(200, { 'content-length': '100' }), 40, 100), { restart: true, start: 0 });
});

test('wrong ranges, total sizes, response encoding and gate failures are rejected before writing', () => {
  for (const headers of [
    { 'content-range': 'bytes 0-99/100', 'content-length': '100' },
    { 'content-range': 'bytes 40-80/100', 'content-length': '41' },
    { 'content-range': 'bytes 40-99/101', 'content-length': '60' },
    { 'content-range': 'bytes 40-99/*', 'content-length': '60' },
    { 'content-range': 'bytes 40-99/100', 'content-length': '61' },
    { 'content-range': '', 'content-length': '60' },
  ]) assert.throws(() => validateDownloadResponse(response(206, headers), 40, 100));
  assert.throws(() => validateDownloadResponse(response(200, { 'content-encoding': 'gzip' }), 0, 100));
  assert.throws(() => validateDownloadResponse(response(401), 0, 100), /Accept this model’s terms/);
  assert.throws(() => validateDownloadResponse(response(403), 0, 100), /read token/);
  assert.throws(() => validateDownloadResponse(response(416), 40, 100));
  assert.throws(() => validateDownloadResponse(response(200), 100, 100));
});

test('partial filesystem writes do not skip bytes, overrun storage, or truncate large offsets', () => {
  const calls: { at: number; bytes: number[] }[] = [];
  const store: ByteStore = {
    getSize: () => 0, read: () => 0, truncate: () => {}, flush: () => {},
    write(bytes, { at }) { const count = Math.min(2, bytes.length); calls.push({ at, bytes: [...bytes.subarray(0, count)] }); return count; },
  };
  const start = 4_300_000_000;
  assert.equal(writeAll(store, new Uint8Array([1, 2, 3, 4, 5]), start, start + 5), start + 5);
  assert.deepEqual(calls, [{ at: start, bytes: [1, 2] }, { at: start + 2, bytes: [3, 4] }, { at: start + 4, bytes: [5] }]);
  const before = calls.length;
  assert.throws(() => writeAll(store, new Uint8Array(6), start, start + 5), /exceeded/);
  assert.equal(calls.length, before);
  assert.throws(() => writeAll({ ...store, write: () => 0 }, new Uint8Array(2), 0, 2), /could not save/);
  assert.throws(() => writeAll({ ...store, write: () => 3 }, new Uint8Array(2), 0, 2), /could not save/);
});

test('only an exact completed marker identifies an installed checkpoint', () => {
  const marker = { version: 1, modelId: MEDGEMMA.id, revision: MEDGEMMA.revision, sha256: MEDGEMMA.sha256, bytes: MEDGEMMA.bytes, verifiedAt: '2026-12-03T00:00:00Z' };
  assert.equal(markerMatches(marker, MEDGEMMA, MEDGEMMA.bytes), true);
  assert.equal(markerMatches(null, MEDGEMMA, MEDGEMMA.bytes), false);
  assert.equal(markerMatches(marker, MEDGEMMA, MEDGEMMA.bytes - 1), false);
  for (const change of [{ version: 2 }, { modelId: 'another-model' }, { revision: 'main' }, { sha256: '0'.repeat(64) }, { bytes: 1 }, { verifiedAt: 'invalid' }]) {
    assert.equal(markerMatches({ ...marker, ...change }, MEDGEMMA, MEDGEMMA.bytes), false);
  }
});

test('reported progress is bounded and never invents completed bytes', () => {
  assert.equal(makeStatus(MEDGEMMA, 'downloading', 'Progress', 1024).receivedBytes, 1024);
  assert.equal(makeStatus(MEDGEMMA, 'downloading', 'Progress', 1024).progress, 1024 / MEDGEMMA.bytes);
  assert.equal(makeStatus(MEDGEMMA, 'paused', 'Paused', -1).progress, 0);
  assert.equal(makeStatus(MEDGEMMA, 'installed', 'Ready', MEDGEMMA.bytes + 100).progress, 1);
});
