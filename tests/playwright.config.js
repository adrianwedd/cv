// @ts-check
const { defineConfig } = require('@playwright/test');
const path = require('path');

module.exports = defineConfig({
  testDir: '.',
  testMatch: 'smoke.test.js',
  timeout: 30000,
  retries: 0,
  // One worker: the suite drives a single static server for the whole repo, and
  // parallel workers made the section-visibility assertions flake under load
  // (the DOM is populated by module JS after networkidle). Deterministic beats
  // fast here; use --workers=N locally when iterating on one test.
  workers: 1,
  use: {
    baseURL: 'http://localhost:8274',
    headless: true,
    launchOptions: process.env.PLAYWRIGHT_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
      : {},
  },
  webServer: {
    command: 'python3 -m http.server 8274',
    cwd: path.resolve(__dirname, '..'),
    port: 8274,
    reuseExistingServer: !process.env.CI,
  },
});
