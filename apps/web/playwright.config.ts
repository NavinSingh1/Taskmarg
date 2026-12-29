import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

if (existsSync('../../.env')) process.loadEnvFile('../../.env');
const database = process.env.TEST_DATABASE_URL ?? 'postgresql://trestle:trestle@localhost:5432/trestle_test';
const web = process.env.WEB_URL ?? 'http://localhost:3000';
const api = process.env.API_URL ?? 'http://localhost:4000';
const chrome = process.env.PLAYWRIGHT_CHROMIUM; // only needed where the browser is installed somewhere unusual
const launchOptions = chrome ? { executablePath: chrome } : {};

/** Runs the built app (npm run build first) against the test database. Stop "npm run dev" before, because the ports are the same. */
export default defineConfig({
  testDir: './e2e', outputDir: './e2e/.results', timeout: 60_000, expect: { timeout: 10_000 }, workers: 1, fullyParallel: false, retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'e2e/.report' }]],
  use: { baseURL: web, launchOptions, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', testIgnore: /phone\.spec/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions } },
    { name: 'phone', testMatch: /(screens|phone)\.spec/, use: { ...devices['Pixel 7'], launchOptions } },
    { name: 'tablet', testMatch: /screens\.spec/, use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 }, launchOptions } },
  ],
  webServer: [
    { command: 'npm run db:reset -w @trestle/api && npm run db:seed -w @trestle/api && npm run start -w @trestle/api', cwd: '../..', url: `${api}/api/v1/health`, timeout: 90_000, env: { DATABASE_URL: database, REDIS_URL: '', SMTP_URL: '', S3_BUCKET: '', BILLING_PROVIDER: 'mock', DEMO_MODE: 'true' } },
    { command: 'npm run start -w @trestle/web', cwd: '../..', url: web, timeout: 60_000 },
  ],
});
