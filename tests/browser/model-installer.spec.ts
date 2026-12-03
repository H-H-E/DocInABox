import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { FIXTURE_BYTES, FIXTURE_SPEC, FIXTURE_TOKEN } from './model-harness.vite';
import type { ModelSpec } from '../../src/models/catalog';
import type { InstallStatus } from '../../src/models/installer';
import type {} from './model-harness';

const ORIGIN = 'http://127.0.0.1:4174';
const HARNESS = `${ORIGIN}/model-harness.html`;
type StreamMode = 'ok' | 'slow' | 'ignore' | 'bad-range' | 'corrupt';
const streamURL = (mode: StreamMode) => `${ORIGIN}/fixtures/${mode}/models/${FIXTURE_SPEC.filename}`;
const expectedFile = { name: FIXTURE_SPEC.filename, size: FIXTURE_SPEC.bytes, sha256: FIXTURE_SPEC.sha256 };

async function open(page: Page, spec: ModelSpec = FIXTURE_SPEC) {
  await page.goto(HARNESS);
  await page.waitForFunction(() => Boolean(window.modelHarness));
  await page.evaluate(value => window.modelHarness.configure(value), spec);
}

async function settled(page: Page, phase: InstallStatus['phase']) {
  await expect.poll(() => page.evaluate(() => {
    const result = window.modelHarness.result();
    return result.running ? 'running' : result.status.phase;
  })).toBe(phase);
  const result = await page.evaluate(() => window.modelHarness.result());
  expect(result.violations).toEqual([]);
  return result;
}

async function provider(context: BrowserContext, mode: () => StreamMode) {
  const requests: { method: string; headers: Record<string, string> }[] = [];
  await context.route(FIXTURE_SPEC.downloadUrl, async route => {
    const request = route.request();
    const headers = await request.allHeaders();
    requests.push({ method: request.method(), headers });
    const cors = {
      'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS',
      'access-control-allow-headers': 'authorization, range',
    };
    if (request.method() === 'OPTIONS') await route.fulfill({ status: 204, headers: cors });
    else await route.fulfill({ status: 302, headers: { ...cors, location: streamURL(mode()) } });
  });
  return requests;
}

function localRequests(context: BrowserContext) {
  const pending: Promise<{ url: string; headers: Record<string, string> }>[] = [];
  context.on('request', request => {
    if (request.url().startsWith(`${ORIGIN}/fixtures/`)) pending.push(request.allHeaders().then(headers => ({ url: request.url(), headers })));
  });
  return () => Promise.all(pending);
}

async function pauseDownload(page: Page) {
  await page.evaluate(token => window.modelHarness.start(token, 128 * 1024), FIXTURE_TOKEN);
  const result = await settled(page, 'paused');
  expect(result.failure).toBeNull();
  expect(result.status.receivedBytes).toBeGreaterThan(0);
  expect(result.status.receivedBytes).toBeLessThan(FIXTURE_SPEC.bytes);
  const snapshot = await page.evaluate(token => window.modelHarness.storage(token), FIXTURE_TOKEN);
  expect(snapshot.files.find(file => file.path.endsWith('/model.part'))?.bytes).toBe(result.status.receivedBytes);
  expect(snapshot.files.some(file => file.path.endsWith('/installed.json'))).toBe(false);
  return result.status.receivedBytes;
}

test('production worker verifies a synthetic checkpoint and retains closed files across tabs and reloads', async ({ page, context }) => {
  const requests = await provider(context, () => 'ok');
  const redirectedRequests = localRequests(context);
  const failures: string[] = [];
  const workerPolicies: string[] = [];
  context.on('response', response => {
    if (/\/assets\/install\.worker-[^/]+\.js$/.test(new URL(response.url()).pathname)) {
      workerPolicies.push(response.headers()['content-security-policy'] ?? '');
    }
  });
  page.on('pageerror', error => failures.push(error.message));
  await open(page);
  await page.evaluate(token => window.modelHarness.start(token), FIXTURE_TOKEN);
  const result = await settled(page, 'installed');
  expect(result.failure).toBeNull();
  expect(result.status.receivedBytes).toBe(FIXTURE_SPEC.bytes);
  expect(await page.evaluate(() => window.modelHarness.file())).toEqual(expectedFile);
  expect((await page.evaluate(() => window.modelHarness.inspect())).phase).toBe('installed');
  expect(requests.filter(request => request.method === 'GET')).toHaveLength(1);
  expect(requests.find(request => request.method === 'GET')?.headers.authorization).toBe(`Bearer ${FIXTURE_TOKEN}`);
  const redirects = await redirectedRequests();
  expect(redirects).toHaveLength(1);
  expect(redirects.every(request => !request.headers.authorization)).toBe(true);
  expect(workerPolicies).toHaveLength(1);
  expect(workerPolicies[0]).toContain("script-src 'self' 'wasm-unsafe-eval'");
  expect(workerPolicies[0]).not.toContain("'unsafe-eval'");

  // A new worker and tab can immediately open the file: no write handle or
  // cross-tab lock is left behind by the completed installation.
  const second = await context.newPage();
  await open(second);
  expect((await second.evaluate(() => window.modelHarness.inspect())).phase).toBe('installed');
  expect(await second.evaluate(() => window.modelHarness.file())).toEqual(expectedFile);
  await second.close();

  await page.reload();
  await page.waitForFunction(() => Boolean(window.modelHarness));
  await page.evaluate(value => window.modelHarness.configure(value), FIXTURE_SPEC);
  expect((await page.evaluate(() => window.modelHarness.inspect())).phase).toBe('installed');
  expect(await page.evaluate(() => window.modelHarness.file())).toEqual(expectedFile);
  const snapshot = await page.evaluate(token => window.modelHarness.storage(token), FIXTURE_TOKEN);
  expect(snapshot.files).toHaveLength(2);
  expect(snapshot.files.every(file => !file.containsSecret)).toBe(true);
  expect(JSON.parse(snapshot.files.find(file => file.path.endsWith('/installed.json'))!.metadata!)).toMatchObject({
    version: 1, sha256: FIXTURE_SPEC.sha256, bytes: FIXTURE_SPEC.bytes, revision: FIXTURE_SPEC.revision,
  });
  expect(snapshot.localStorage).toEqual({});
  expect(snapshot.sessionStorage).toEqual({});
  expect(snapshot.cacheNames).toEqual([]);
  expect(snapshot.databaseNames).toEqual([]);
  expect(requests.filter(request => request.method === 'GET')).toHaveLength(1);
  expect(failures).toEqual([]);
});

test('paused bytes survive reload and resume with an exact HTTP Range request', async ({ page, context }) => {
  let mode: StreamMode = 'slow';
  const requests = await provider(context, () => mode);
  await open(page);
  const saved = await pauseDownload(page);
  await page.reload();
  await page.waitForFunction(() => Boolean(window.modelHarness));
  await page.evaluate(value => window.modelHarness.configure(value), FIXTURE_SPEC);
  expect(await page.evaluate(() => window.modelHarness.inspect())).toMatchObject({ phase: 'paused', receivedBytes: saved });
  mode = 'ok';
  await page.evaluate(token => window.modelHarness.start(token), FIXTURE_TOKEN);
  await settled(page, 'installed');
  expect(requests.filter(request => request.method === 'GET').at(-1)?.headers.range).toBe(`bytes=${saved}-`);
  expect(await page.evaluate(() => window.modelHarness.file())).toEqual(expectedFile);
});

test('an ignored Range response replaces the partial file and restarts the streaming digest', async ({ page, context }) => {
  let mode: StreamMode = 'slow';
  const requests = await provider(context, () => mode);
  await open(page);
  const saved = await pauseDownload(page);
  mode = 'ignore';
  await page.evaluate(token => window.modelHarness.start(token), FIXTURE_TOKEN);
  await settled(page, 'installed');
  expect(requests.filter(request => request.method === 'GET').at(-1)?.headers.range).toBe(`bytes=${saved}-`);
  expect(await page.evaluate(() => window.modelHarness.file())).toEqual(expectedFile);
});

test('a malformed resumed range cannot append bytes or publish an installed marker', async ({ page, context }) => {
  let mode: StreamMode = 'slow';
  await provider(context, () => mode);
  await open(page);
  const saved = await pauseDownload(page);
  mode = 'bad-range';
  await page.evaluate(token => window.modelHarness.start(token), FIXTURE_TOKEN);
  const result = await settled(page, 'error');
  expect(result.failure).toMatch(/unverifiable byte range/);
  const snapshot = await page.evaluate(token => window.modelHarness.storage(token), FIXTURE_TOKEN);
  expect(snapshot.files.find(file => file.path.endsWith('/model.part'))?.bytes).toBe(saved);
  expect(snapshot.files.some(file => file.path.endsWith('/installed.json'))).toBe(false);
  expect(await page.evaluate(() => window.modelHarness.file())).toBeNull();
  mode = 'ok';
  await page.evaluate(token => window.modelHarness.start(token), FIXTURE_TOKEN);
  await settled(page, 'installed');
  expect(await page.evaluate(() => window.modelHarness.file())).toEqual(expectedFile);
});

test('checksum corruption is discarded and never becomes an installed model', async ({ page, context }) => {
  await provider(context, () => 'corrupt');
  await open(page);
  await page.evaluate(token => window.modelHarness.start(token), FIXTURE_TOKEN);
  const result = await settled(page, 'error');
  expect(result.failure).toMatch(/checksum mismatch/);
  expect(await page.evaluate(() => window.modelHarness.file())).toBeNull();
  const snapshot = await page.evaluate(token => window.modelHarness.storage(token), FIXTURE_TOKEN);
  expect(snapshot.files.find(file => file.path.endsWith('/model.part'))?.bytes).toBe(0);
  expect(snapshot.files.some(file => file.path.endsWith('/installed.json'))).toBe(false);
});

test('resume rehashes a saved prefix and rejects a modified partial file', async ({ page, context }) => {
  let mode: StreamMode = 'slow';
  await provider(context, () => mode);
  await open(page);
  await pauseDownload(page);
  await page.evaluate(() => window.modelHarness.corruptSavedPrefix());
  mode = 'ok';
  await page.evaluate(token => window.modelHarness.start(token), FIXTURE_TOKEN);
  const result = await settled(page, 'error');
  expect(result.failure).toMatch(/checksum mismatch/);
  expect(await page.evaluate(() => window.modelHarness.file())).toBeNull();
});

test('same-origin checkpoint provisioning sends no token and uses the same integrity boundary', async ({ page, context }) => {
  const requests = localRequests(context);
  const spec = { ...FIXTURE_SPEC, downloadUrl: streamURL('ok') };
  await open(page, spec);
  // Even if a caller supplies a token, a local source must never receive it.
  await page.evaluate(token => window.modelHarness.start(token), FIXTURE_TOKEN);
  await settled(page, 'installed');
  expect(await page.evaluate(() => window.modelHarness.file())).toEqual(expectedFile);
  const sent = await requests();
  expect(sent).toHaveLength(1);
  expect(sent[0].headers.authorization).toBeUndefined();
  const snapshot = await page.evaluate(token => window.modelHarness.storage(token), FIXTURE_TOKEN);
  expect(snapshot.files.every(file => !file.containsSecret)).toBe(true);
  await page.evaluate(() => window.modelHarness.remove());
  expect((await page.evaluate(() => window.modelHarness.inspect())).phase).toBe('idle');
  expect((await page.evaluate(token => window.modelHarness.storage(token), FIXTURE_TOKEN)).files).toEqual([]);
});

test('a local synthetic file is streamed into OPFS, verified, and retained', async ({ page, context }) => {
  const remote: string[] = [];
  context.on('request', request => { if (new URL(request.url()).origin !== ORIGIN) remote.push(request.url()); });
  await open(page);
  await page.evaluate(bytes => window.modelHarness.importBytes(bytes), [...FIXTURE_BYTES]);
  await settled(page, 'installed');
  expect(await page.evaluate(() => window.modelHarness.file())).toEqual(expectedFile);
  expect(remote).toEqual([]);
});

test('a second tab cannot change a model while another tab holds the download lock', async ({ page, context }) => {
  const requests = await provider(context, () => 'slow');
  await open(page);
  const second = await context.newPage();
  await open(second);
  await page.evaluate(token => window.modelHarness.start(token), FIXTURE_TOKEN);
  await expect.poll(() => requests.filter(request => request.method === 'GET').length).toBe(1);
  await second.evaluate(token => window.modelHarness.start(token), FIXTURE_TOKEN);
  const result = await settled(second, 'error');
  expect(result.failure).toMatch(/Another tab/);
  await settled(page, 'installed');
  expect((await second.evaluate(() => window.modelHarness.inspect())).phase).toBe('installed');
  expect(await second.evaluate(() => window.modelHarness.file())).toEqual(expectedFile);
  await second.close();
});
