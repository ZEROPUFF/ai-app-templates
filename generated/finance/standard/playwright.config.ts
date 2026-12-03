import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright end-to-end tests (spec 13.2).
 * Requires browsers once per machine: `npx playwright install chromium`.
 * The static-check chain (spec 13.1) does not run e2e; CI / cloud build may.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
})
