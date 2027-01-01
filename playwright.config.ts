import { defineConfig } from '@playwright/test';

const site = (port: number) => ({ command: `node tests/serve.mjs ${port}`, url: `http://localhost:${port}/`, reuseExistingServer: false });
// Uses the Chrome already on this computer. `real` is the site as published, `full` has fake entries.
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  workers: 4,
  reporter: 'line',
  use: { channel: 'chrome' },
  projects: [
    { name: 'real', use: { baseURL: 'http://localhost:4401' }, testMatch: ['site.spec.ts'] },
    { name: 'full', use: { baseURL: 'http://localhost:4402' }, testMatch: ['site.spec.ts', 'entries.spec.ts'] },
    { name: 'workspace', testMatch: ['workspace.spec.ts'] },
  ],
  webServer: [
    { ...site(4401), env: { ROOT: 'dist' } },
    { ...site(4402), env: { ROOT: '.fixtures/dist' } },
  ],
});
