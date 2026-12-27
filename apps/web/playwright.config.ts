import { defineConfig, devices } from '@playwright/test'
import { config as loadEnv } from 'dotenv'
import { existsSync } from 'fs'
import { resolve } from 'path'

/**
 * Ensure required env vars are loaded before Playwright starts.
 * We read .env.local first (per Next.js convention), then .env as fallback.
 */
const envFiles = ['.env.local', '.env']
for (const file of envFiles) {
  const filePath = resolve(process.cwd(), file)
  if (existsSync(filePath)) {
    loadEnv({ path: filePath, override: false })
  }
}

if (!process.env.NEXT_PUBLIC_API_URL) {
  const defaultApiUrl = 'http://localhost:5001'
  console.warn(`NEXT_PUBLIC_API_URL is not set. Defaulting to ${defaultApiUrl} for Playwright tests.`)
  process.env.NEXT_PUBLIC_API_URL = defaultApiUrl
}

/**
 * Playwright configuration for E2E tests
 * See https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.{spec.ts,e2e.ts}',
  
  // Run tests in parallel
  fullyParallel: true,
  
  // Fail the build on CI if you accidentally left test.only in the source code
  forbidOnly: !!process.env.CI,
  
  // Retry on CI only
  retries: process.env.CI ? 2 : 0,
  
  // Opt out of parallel tests on CI
  workers: process.env.CI ? 1 : undefined,
  
  // Reporter configuration
  reporter: [
    ['html', { outputFolder: 'playwright-report' }],
    ['list'],
    ['json', { outputFile: 'playwright-results.json' }],
  ],
  
  // Shared settings for all tests
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 10000,
  },
  
  // Test timeout
  timeout: 30000,
  
  // Configure projects for major browsers
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    
    // Uncomment for cross-browser testing
    // {
    //   name: 'firefox',
    //   use: { ...devices['Desktop Firefox'] },
    // },
    // {
    //   name: 'webkit',
    //   use: { ...devices['Desktop Safari'] },
    // },
    
    // Mobile testing
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
  ],
  
  // Run local dev server before starting tests
  // If server is already running (dev or prod), reuse it
  webServer: {
    command: 'bun run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: true, // Always reuse existing server (dev or prod)
    timeout: 120 * 1000,
  },
})

