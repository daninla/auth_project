import { defineConfig } from '@playwright/test';
import { API_PORT, apiEnv, WEB_PORT } from './e2e/env';

export default defineConfig({
  testDir: './e2e',
  testMatch: '*.spec.ts',
  workers: 1,
  timeout: 60_000,
  reporter: 'list',
  globalSetup: './e2e/global-setup.ts',
  // Uses the locally installed Chrome, so no browser download is needed.
  use: { baseURL: `http://localhost:${WEB_PORT}`, channel: 'chrome', trace: 'retain-on-failure' },
  webServer: [
    {
      command: 'node apps/api/dist/main.js',
      url: `http://localhost:${API_PORT}/api/v1/docs-json`,
      env: apiEnv,
      reuseExistingServer: false,
    },
    {
      command: `pnpm --filter @auth/web exec vite preview --port ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}`,
      env: { API_URL: `http://localhost:${API_PORT}` },
      reuseExistingServer: false,
    },
  ],
});
