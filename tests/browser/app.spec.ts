import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import type { ModelSpec } from '../../src/models/catalog';
const MEDGEMMA = JSON.parse(fs.readFileSync(new URL('../../src/data/model-catalog.json', import.meta.url), 'utf8')) as ModelSpec;

test('startup, safety interruption, correction and keyboard focus work without remote requests', async ({ page }) => {
  const errors: string[] = [];
  const external: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (!new URL(request.url()).hostname.match(/^(127\.0\.0\.1|localhost)$/)) external.push(request.url()); });
  await page.goto('/');
  await expect(page.getByText('Synthetic cases only. Not validated for diagnosis, treatment, or patient care.')).toBeVisible();
  await expect(page.locator('#current-question')).toHaveText('Is the person struggling to breathe right now?');
  await page.locator('[data-answer="unknown"]').click();
  await expect(page.locator('#current-question')).toBeFocused();
  await expect(page.locator('#current-question')).toContainText('chest');
  await page.locator('[data-answer="present"]').click();
  await expect(page.getByRole('heading', { name: 'A warning sign takes priority.' })).toBeVisible();
  await expect(page.locator('[data-answer]')).toHaveCount(0);
  await page.locator('nav [data-view="clinical"]').click();
  await page.locator('#finding-chest_pressure').selectOption('absent');
  await expect(page.getByRole('heading', { name: 'Safety information is incomplete' })).toBeVisible();
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test('clinical handoff, safe text rendering and explicit local persistence', async ({ page }) => {
  let dialogs = 0;
  page.on('dialog', async dialog => { dialogs++; await dialog.dismiss(); });
  await page.goto('/');
  await page.locator('#scenario').selectOption('injection');
  await page.locator('nav [data-view="clinical"]').click();
  await expect(page.locator('#chief-complaint')).toHaveValue(/<script>alert\(1\)<\/script>/);
  await expect(page.locator('#handoff')).toHaveValue(/SYNTHETIC RESEARCH HANDOFF/);
  expect(dialogs).toBe(0);
  await page.locator('nav [data-view="device"]').click();
  await page.getByRole('button', { name: 'Save this practice session', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Synthetic practice session saved' })).toBeVisible();
  await page.reload();
  await page.locator('nav [data-view="device"]').click();
  await expect(page.getByRole('button', { name: 'Restore saved session' })).toBeEnabled();
  await page.getByRole('button', { name: 'Restore saved session' }).click();
  await expect(page.locator('#scenario')).toHaveValue('injection');
  await page.locator('nav [data-view="device"]').click();
  await page.getByRole('button', { name: 'Delete saved practice data' }).click();
  await expect(page.getByRole('button', { name: 'Restore saved session' })).toBeDisabled();
});

test('the verified production app reloads offline and the reference and rules still work', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.locator('nav [data-view="device"]').click();
  await page.getByRole('button', { name: 'Refresh status' }).click();
  await expect(page.locator('.device-stat').filter({ hasText: 'APP CACHE' }).getByRole('heading')).toHaveText('Available');
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: /One question/ })).toBeVisible();
  await page.locator('nav [data-view="reference"]').click();
  await page.locator('#reference-search').fill('malaria');
  await expect(page.locator('.reference-card')).toHaveCount(1);
  await expect(page.locator('.reference-card')).toContainText('Malaria consideration');
  await page.locator('nav [data-view="interview"]').click();
  await page.locator('#scenario').selectOption('stroke-emergency');
  await expect(page.getByRole('heading', { name: 'Emergency action in this simulated case' })).toBeVisible();
  await context.setOffline(false);
});

test('reference search and English/Arabic question navigation preserve structured meaning', async ({ page }) => {
  await page.goto('/');
  await page.locator('#locale').selectOption('ar');
  await expect(page.locator('.question-content[dir="rtl"]')).toBeVisible();
  await expect(page.locator('#current-question')).toContainText('التنفس');
  await expect(page.getByText('Draft Arabic interface; not clinically validated.')).toBeVisible();
  await page.locator('[data-answer="present"]').click();
  await expect(page.getByRole('heading', { name: 'Emergency action in this simulated case' })).toBeVisible();
  await page.locator('nav [data-view="reference"]').click();
  await page.locator('#reference-search').fill('xyzzynonexistent123');
  await expect(page.getByRole('heading', { name: 'No matching teaching record' })).toBeVisible();
});

test('mobile and desktop layouts fit the viewport and retain accessible touch controls', async ({ page }) => {
  fs.mkdirSync('docs/screenshots', { recursive: true });
  await page.goto('/');
  await page.screenshot({ path: 'docs/screenshots/interview-desktop.png', fullPage: true });
  await page.locator('nav [data-view="device"]').click();
  await expect(page.getByRole('button', { name: 'Install MedGemma', exact: true })).toBeEnabled();
  await page.screenshot({ path: 'docs/screenshots/model-install-desktop.png', fullPage: true });
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const view of ['interview', 'clinical', 'reference', 'device']) {
      await page.locator(`nav [data-view="${view}"]`).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${view} at ${width}px`).toBe(true);
    }
  }
  await expect(page.getByRole('button', { name: 'Install MedGemma', exact: true })).toBeEnabled();
  await page.screenshot({ path: 'docs/screenshots/model-install-mobile.png', fullPage: true });
  await page.locator('nav [data-view="interview"]').click();
  const controls = await page.locator('[data-answer]').evaluateAll(elements => elements.map(e => e.getBoundingClientRect().height));
  expect(controls.every(h => h >= 44)).toBe(true);
  await page.screenshot({ path: 'docs/screenshots/interview-mobile.png', fullPage: true });
});

test.describe('the pinned MedGemma installer', () => {
  // Routing these tests must observe worker requests directly, without a service-worker cache.
  test.use({ serviceWorkers: 'block' });

  test('wrong-size files are rejected by import and direct loading while reference mode remains usable', async ({ page }) => {
    const remote: string[] = [];
    page.on('request', request => { if (!new URL(request.url()).hostname.match(/^(127\.0\.0\.1|localhost)$/)) remote.push(request.url()); });
    for (const label of ['Import model file', 'Load file for this tab']) {
      // A fresh page prevents the first action's error toast from satisfying the second assertion.
      await page.goto('/');
      await page.locator('nav [data-view="device"]').click();
      await expect(page.getByRole('button', { name: 'Install MedGemma', exact: true })).toBeEnabled();
      await page.locator('.model-import summary').click();
      await page.locator('#model-file').setInputFiles({ name: MEDGEMMA.filename, mimeType: 'application/octet-stream', buffer: Buffer.from('not a model') });
      await expect(page.locator('#model-sha')).toHaveCount(0);
      await expect(page.locator('.toast')).toHaveText('');
      await page.getByRole('button', { name: label, exact: true }).click();
      await expect(page.locator('.toast')).toContainText('does not match the official 4.69 GB MedGemma checkpoint');
      await expect(page.locator('.device-stat').filter({ hasText: 'MEDGEMMA 2 E4B' }).getByRole('heading')).toHaveText('Not installed');
    }
    expect(remote).toEqual([]);
    await page.locator('nav [data-view="reference"]').click();
    await page.locator('#reference-search').fill('malaria');
    await expect(page.locator('.reference-card')).toHaveCount(1);
    await page.locator('nav [data-view="interview"]').click();
    await page.locator('#scenario').selectOption('breathing-emergency');
    await expect(page.getByRole('heading', { name: 'Emergency action in this simulated case' })).toBeVisible();
  });

  test('invalid and denied tokens are cleared, never persisted, and never disable reference mode', async ({ page, context, baseURL }) => {
    const token = 'hf_DocInABoxBrowserTestDenied0123456789';
    const invalidToken = 'invalid-browser-test-token';
    const providerRequests: { url: string; authorization: string | undefined }[] = [];
    const otherRemoteRequests: string[] = [];
    const consoleMessages: string[] = [];
    const origin = new URL(baseURL!).origin;
    const cdp = await context.newCDPSession(page);
    // Exercise authorization independent of the CI machine's transient disk quota.
    await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 20 * 1024 ** 3 });
    context.on('request', request => {
      const url = new URL(request.url());
      if (url.origin !== origin && url.origin !== 'https://huggingface.co') otherRemoteRequests.push(request.url());
    });
    page.on('console', message => consoleMessages.push(message.text()));
    await context.route('https://huggingface.co/**', async route => {
      providerRequests.push({ url: route.request().url(), authorization: route.request().headers().authorization });
      await route.fulfill({ status: 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, range' }, body: JSON.stringify({ error: 'Access denied by test fixture' }) });
    });
    await page.goto('/');
    await page.locator('nav [data-view="device"]').click();
    const install = page.getByRole('button', { name: 'Install MedGemma', exact: true });
    const field = page.locator('#model-token');
    await expect(install).toBeEnabled();
    await expect(field).toHaveAttribute('type', 'password');
    expect(providerRequests).toEqual([]);
    expect(otherRemoteRequests).toEqual([]);

    await field.fill(invalidToken);
    await install.click();
    await expect(field).toHaveValue('');
    await expect(page.locator('.toast')).toContainText('Enter a Hugging Face read token');
    await expect(install).toBeEnabled();
    expect(providerRequests).toEqual([]);

    await field.fill(token);
    await page.getByRole('button', { name: 'Save this practice session', exact: true }).click();
    await expect(field).toHaveValue(token);
    expect(await page.content()).not.toContain(token);
    await page.getByRole('button', { name: 'Refresh status', exact: true }).click();
    await expect(field).toHaveValue(token);
    await install.click();
    await expect(field).toHaveValue('');
    await expect(page.locator('.model-install-status')).toContainText('Hugging Face denied access. Accept this model’s terms');
    expect(providerRequests).toEqual([{ url: MEDGEMMA.downloadUrl, authorization: `Bearer ${token}` }]);
    expect(otherRemoteRequests).toEqual([]);
    expect(await page.content()).not.toContain(token);
    expect(await page.content()).not.toContain(invalidToken);
    expect(consoleMessages.join('\n')).not.toContain(token);

    const savedValues = await page.evaluate(async () => {
      const databases = await indexedDB.databases();
      const records: unknown[] = [];
      for (const info of databases) {
        if (!info.name) continue;
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open(info.name!);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        try {
          for (const name of database.objectStoreNames) {
            const values = await new Promise<unknown[]>((resolve, reject) => {
              const request = database.transaction(name, 'readonly').objectStore(name).getAll();
              request.onsuccess = () => resolve(request.result);
              request.onerror = () => reject(request.error);
            });
            records.push({ database: info.name, store: name, values });
          }
        } finally { database.close(); }
      }
      return JSON.stringify({ local: Object.entries(localStorage), session: Object.entries(sessionStorage), records });
    });
    expect(savedValues).toContain('sessions');
    expect(savedValues).not.toContain(token);
    expect(savedValues).not.toContain(invalidToken);
    await page.locator('nav [data-view="reference"]').click();
    await page.locator('#reference-search').fill('malaria');
    await expect(page.locator('.reference-card')).toHaveCount(1);
    await page.locator('nav [data-view="interview"]').click();
    await page.locator('#scenario').selectOption('stroke-emergency');
    await expect(page.getByRole('heading', { name: 'Emergency action in this simulated case' })).toBeVisible();
    await page.reload();
    await page.locator('nav [data-view="device"]').click();
    await expect(field).toHaveValue('');
    expect(providerRequests).toHaveLength(1);
  });

  test('a supplied checkpoint uses the fixed app path and ignores a malicious manifest URL', async ({ page, context, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    const suppliedUrl = `${origin}/models/${MEDGEMMA.filename}`;
    const forbiddenUrl = 'https://untrusted.invalid/collect-model-token';
    const modelRequests: { url: string; authorization: string | undefined }[] = [];
    const remote: string[] = [];
    const cdp = await context.newCDPSession(page);
    await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 20 * 1024 ** 3 });
    context.on('request', request => { if (new URL(request.url()).origin !== origin) remote.push(request.url()); });
    await context.route('**/models/manifest.json', route => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ ...MEDGEMMA, downloadUrl: forbiddenUrl }),
    }));
    await context.route(suppliedUrl, async route => {
      modelRequests.push({ url: route.request().url(), authorization: route.request().headers().authorization });
      // Do not transfer the real 4.69 GB checkpoint in a browser test.
      await route.fulfill({ status: 503, contentType: 'text/plain', body: 'Model source fixture intentionally unavailable' });
    });
    await context.route('https://untrusted.invalid/**', route => route.abort());
    await context.route('https://huggingface.co/**', route => route.abort());
    await page.goto('/');
    await page.locator('nav [data-view="device"]').click();
    const install = page.getByRole('button', { name: 'Install MedGemma', exact: true });
    await expect(install).toBeEnabled();
    await expect(page.getByText('Model supplied with this installation', { exact: true })).toBeVisible();
    await expect(page.locator('#model-token')).toHaveCount(0);
    expect(modelRequests).toEqual([]);
    expect(remote).toEqual([]);
    await install.click();
    await expect(page.locator('.model-install-status')).toContainText('The model provider did not return a complete downloadable response');
    expect(modelRequests).toEqual([{ url: suppliedUrl, authorization: undefined }]);
    expect(remote).toEqual([]);
    await expect(page.getByRole('button', { name: 'Load installed model', exact: true })).toHaveCount(0);
  });
});
