import { defineConfig } from '@playwright/test';
import { randomBytes } from 'node:crypto';
process.env.E2E_PASSWORD ??= randomBytes(18).toString('hex');
export default defineConfig({
  testDir: './tests/e2e', fullyParallel: false, workers: 1,
  timeout: 60000, expect: { timeout: 10000 },
  reporter: 'list',
  use: { baseURL: 'http://localhost:5174', channel: process.env.PLAYWRIGHT_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chromium'), headless: true, timezoneId: 'America/Cuiaba', trace: 'retain-on-failure' },
  webServer: [
    { command: 'node server/tests/e2e-server.mjs', url: 'http://127.0.0.1:3334/api/health', timeout: 60000, reuseExistingServer: false },
    { command: 'npm run dev -- --port 5174', url: 'http://localhost:5174', env: { API_PROXY_TARGET: 'http://127.0.0.1:3334' }, timeout: 60000, reuseExistingServer: false },
  ],
});
