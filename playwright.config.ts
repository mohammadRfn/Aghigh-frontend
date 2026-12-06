import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e',
  timeout: 90000,
  use: {
    baseURL: process.env.E2E_WEB_URL ?? 'http://localhost:5173',
    trace: 'off',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: process.env.E2E_WEB_URL
    ? []
    : {
        command: 'pnpm dev',
        url: 'http://localhost:5173',
        reuseExistingServer: !process.env.CI,
        env: {
          VITE_API_URL: process.env.E2E_API_URL ?? 'http://localhost:8000/api/v1',
          VITE_API_ORIGIN: new URL(process.env.E2E_API_URL ?? 'http://localhost:8000').origin,
        },
      },
});
