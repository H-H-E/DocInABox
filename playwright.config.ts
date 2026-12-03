import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser', timeout: 30_000, fullyParallel: false, workers: 1,
  reporter: [['list'], ['json', { outputFile: 'evaluation/results/browser-tests.json' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173', viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure', screenshot: 'only-on-failure',
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
      args: process.env.PLAYWRIGHT_CONTAINER_ARGS ? JSON.parse(process.env.PLAYWRIGHT_CONTAINER_ARGS) : [],
    },
  },
  webServer: [{
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173', reuseExistingServer: !process.env.CI, timeout: 30_000,
  }, {
    command: 'node node_modules/vite/bin/vite.js build --config tests/browser/model-harness.vite.ts && node node_modules/vite/bin/vite.js preview --config tests/browser/model-harness.vite.ts',
    url: 'http://127.0.0.1:4174/model-harness.html', reuseExistingServer: !process.env.CI, timeout: 30_000,
  }],
});
