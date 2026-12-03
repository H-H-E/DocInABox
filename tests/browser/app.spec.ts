import { test, expect } from '@playwright/test';
import fs from 'node:fs';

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
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const view of ['interview', 'clinical', 'reference', 'device']) {
      await page.locator(`nav [data-view="${view}"]`).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${view} at ${width}px`).toBe(true);
    }
  }
  await page.locator('nav [data-view="interview"]').click();
  const controls = await page.locator('[data-answer]').evaluateAll(elements => elements.map(e => e.getBoundingClientRect().height));
  expect(controls.every(h => h >= 44)).toBe(true);
  await page.screenshot({ path: 'docs/screenshots/interview-mobile.png', fullPage: true });
});

test('an invalid local model never removes deterministic reference functionality', async ({ page }) => {
  await page.goto('/');
  await page.locator('nav [data-view="device"]').click();
  await page.locator('#model-file').setInputFiles({ name: 'invalid.litertlm', mimeType: 'application/octet-stream', buffer: Buffer.from('not a model') });
  await page.locator('#model-sha').fill('0'.repeat(64));
  await page.getByRole('button', { name: 'Verify & load model' }).click();
  await expect(page.locator('.model-status')).toContainText(/SHA-256 does not match|WebGPU workers|could not finish|worker failed/);
  await page.locator('nav [data-view="interview"]').click();
  await page.locator('#scenario').selectOption('breathing-emergency');
  await expect(page.getByRole('heading', { name: 'Emergency action in this simulated case' })).toBeVisible();
});
